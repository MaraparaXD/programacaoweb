const db = require('./banco');
const { falhar, inteiro, textoOpcional, dataValida, hoje, paginacao, ordenacao, transacao } = require('./util');

// Status em que o pedido pode ser alterado e status que mantêm estoque reservado.
const statusEditaveis = ['rascunho', 'pendente'];
const statusComReserva = ['pendente', 'liberado', 'em_separacao'];
const formasPagamento = ['dinheiro', 'pix', 'boleto', 'cartao', 'transferencia'];

// Desconto máximo permitido por item, em percentual.
const descontoMaximo = 50;

// Busca um registro ativo de uma tabela de apoio; "descricao" é usada nas mensagens de erro.
function registroAtivo(tabela, id, descricao) {
    const registro = inteiro(id, 1) ? db.prepare(`SELECT * FROM ${tabela} WHERE id = ?`).get(id) : null;
    if (!registro) falhar(`Selecione ${descricao}.`);
    if (!registro.ativo) falhar(`O registro escolhido em ${descricao} está inativo.`);
    return registro;
}

// Valida o cabeçalho do pedido (cliente, filial, vendedor, plano e datas).
function validarCabecalho(dados) {
    const cliente = inteiro(dados.cliente_id, 1) ? db.prepare('SELECT * FROM clientes WHERE id = ?').get(dados.cliente_id) : null;
    if (!cliente) falhar('Selecione um cliente válido.');
    if (!cliente.ativo) falhar('Cliente inativo não pode receber pedidos.');
    registroAtivo('filiais', dados.filial_id, 'a filial');
    registroAtivo('vendedores', dados.vendedor_id, 'o vendedor');
    registroAtivo('planos_pagamento', dados.plano_pagamento_id, 'o plano de pagamento');
    if (!formasPagamento.includes(dados.forma_pagamento)) falhar('Selecione uma forma de pagamento válida.');
    const emissao = dados.data_emissao || hoje();
    if (!dataValida(emissao)) falhar('Informe uma data de emissão válida.');
    const entrega = dados.previsao_entrega || null;
    if (entrega && !dataValida(entrega)) falhar('Informe uma previsão de entrega válida.');
    if (entrega && entrega < emissao) falhar('A previsão de entrega não pode ser anterior à emissão.');
    return {
        cliente_id: dados.cliente_id, filial_id: dados.filial_id, vendedor_id: dados.vendedor_id,
        plano_pagamento_id: dados.plano_pagamento_id, forma_pagamento: dados.forma_pagamento,
        data_emissao: emissao, previsao_entrega: entrega,
        observacoes: textoOpcional(dados.observacoes, 'observações', 500)
    };
}

// Valida os itens e calcula preços e totais no servidor (valores em centavos).
function calcularItens(itens) {
    if (!Array.isArray(itens) || itens.length === 0) falhar('Adicione pelo menos um produto ao pedido.');
    if (itens.length > 100) falhar('O pedido aceita no máximo 100 itens.');
    const usados = new Set();
    return itens.map(item => {
        if (!item || typeof item !== 'object') falhar('Item do pedido inválido.');
        if (!inteiro(item.produto_id, 1)) falhar('Informe um produto válido em todos os itens.');
        if (usados.has(item.produto_id)) falhar('O mesmo produto foi informado mais de uma vez.');
        usados.add(item.produto_id);
        const produto = db.prepare('SELECT id, nome, preco_centavos, ativo FROM produtos WHERE id = ?').get(item.produto_id);
        if (!produto) falhar(`Produto ${item.produto_id} não encontrado.`);
        if (!produto.ativo) falhar(`O produto ${produto.nome} está inativo.`);
        if (!inteiro(item.quantidade, 1, 100000)) falhar(`Informe uma quantidade positiva para ${produto.nome}.`);
        const percentual = item.desconto_percentual ?? 0;
        if (!inteiro(percentual, 0, descontoMaximo)) {
            falhar(`Desconto inválido para ${produto.nome}. Use um percentual inteiro de 0 a ${descontoMaximo}.`);
        }
        const bruto = item.quantidade * produto.preco_centavos;
        if (!Number.isSafeInteger(bruto)) falhar(`Valor do item excede o limite permitido para ${produto.nome}.`);
        const desconto = Math.round(bruto * percentual / 100);
        return {
            produto_id: produto.id, nome: produto.nome, quantidade: item.quantidade,
            preco_unitario_centavos: produto.preco_centavos, desconto_percentual: percentual,
            desconto_centavos: desconto, total_centavos: bruto - desconto, bruto
        };
    });
}

// Reserva estoque disponível; a condição no UPDATE impede reservar além do saldo.
function reservarItens(itens) {
    const reservar = db.prepare(`UPDATE produtos SET estoque_reservado = estoque_reservado + ?
        WHERE id = ? AND estoque - estoque_reservado >= ?`);
    for (const item of itens) {
        if (reservar.run(item.quantidade, item.produto_id, item.quantidade).changes !== 1) {
            const produto = db.prepare('SELECT nome, estoque - estoque_reservado AS disponivel FROM produtos WHERE id = ?')
                .get(item.produto_id);
            falhar(`Estoque insuficiente para ${produto.nome}. Disponível: ${produto.disponivel}.`, 409);
        }
    }
}

// Devolve ao disponível as quantidades reservadas pelos itens.
function liberarReservas(itens) {
    const liberar = db.prepare(`UPDATE produtos SET estoque_reservado = estoque_reservado - ?
        WHERE id = ? AND estoque_reservado >= ?`);
    for (const item of itens) {
        if (liberar.run(item.quantidade, item.produto_id, item.quantidade).changes !== 1) {
            falhar('Reserva de estoque inconsistente. Operação cancelada.', 409);
        }
    }
}

// Grava os itens calculados e atualiza os totais do cabeçalho.
function gravarItens(pedidoId, itens) {
    db.prepare('DELETE FROM pedido_itens WHERE pedido_id = ?').run(pedidoId);
    const inserir = db.prepare(`INSERT INTO pedido_itens (pedido_id, produto_id, quantidade, preco_unitario_centavos,
        desconto_percentual, desconto_centavos, total_centavos) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    let subtotal = 0;
    let desconto = 0;
    for (const item of itens) {
        inserir.run(pedidoId, item.produto_id, item.quantidade, item.preco_unitario_centavos,
            item.desconto_percentual, item.desconto_centavos, item.total_centavos);
        subtotal += item.bruto;
        desconto += item.desconto_centavos;
    }
    if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(desconto)) falhar('Total do pedido excede o limite permitido.');
    db.prepare(`UPDATE pedidos SET subtotal_centavos = ?, desconto_centavos = ?, total_centavos = ?,
        atualizado_em = datetime('now', 'localtime') WHERE id = ?`).run(subtotal, desconto, subtotal - desconto, pedidoId);
}

// Lê o cabeçalho do pedido sem detalhes.
function pedidoBase(id) {
    const pedido = inteiro(id, 1) ? db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id) : null;
    if (!pedido) falhar('Pedido não encontrado.', 404);
    return pedido;
}

function itensDoPedido(id) {
    return db.prepare('SELECT produto_id, quantidade FROM pedido_itens WHERE pedido_id = ?').all(id);
}

// Carga ativa (não cancelada) à qual o pedido está associado, se houver.
function cargaAtiva(pedidoId) {
    return db.prepare(`SELECT c.* FROM carga_pedidos cp JOIN cargas c ON c.id = cp.carga_id
        WHERE cp.pedido_id = ? AND cp.ativo = 1 AND c.status <> 'cancelada'`).get(pedidoId) || null;
}

// Pedido completo: cabeçalho, itens com saldo atual, carga e faturamento.
function obter(id, filiaisPermitidas = null) {
    pedidoBase(id);
    if (filiaisPermitidas !== null) {
        const vinculo = db.prepare('SELECT filial_id FROM pedidos WHERE id=?').get(id);
        if (!filiaisPermitidas.includes(vinculo.filial_id)) falhar('Pedido não encontrado.', 404);
    }
    const pedido = db.prepare(`SELECT p.*, c.nome AS cliente, c.documento AS cliente_documento,
        f.nome AS filial, v.nome AS vendedor, pl.descricao AS plano_pagamento, pl.parcelas, pl.prazo_dias
        FROM pedidos p JOIN clientes c ON c.id = p.cliente_id JOIN filiais f ON f.id = p.filial_id
        JOIN vendedores v ON v.id = p.vendedor_id JOIN planos_pagamento pl ON pl.id = p.plano_pagamento_id
        WHERE p.id = ?`).get(id);
    pedido.itens = db.prepare(`SELECT i.*, pr.nome AS descricao, pr.unidade, pr.codigo_barras, pr.estoque,
        pr.estoque_reservado, pr.estoque - pr.estoque_reservado AS estoque_disponivel
        FROM pedido_itens i JOIN produtos pr ON pr.id = i.produto_id WHERE i.pedido_id = ? ORDER BY i.id`).all(id);
    pedido.carga = cargaAtiva(id);
    pedido.faturamento = db.prepare('SELECT * FROM faturamentos WHERE pedido_id = ?').get(id) || null;
    return pedido;
}

// Lista pedidos com filtros por número, cliente, vendedor, período e status.
function listar(parametros, filiaisPermitidas = null) {
    const condicoes = ['1 = 1'];
    const valores = [];
    if (filiaisPermitidas !== null) {
        condicoes.push(filiaisPermitidas.length ? `p.filial_id IN (${filiaisPermitidas.map(() => '?').join(',')})` : '0=1');
        valores.push(...filiaisPermitidas);
    }
    const numero = parametros.get('numero');
    if (numero) {
        if (!inteiro(Number(numero), 1)) falhar('Número do pedido inválido.');
        condicoes.push('p.id = ?');
        valores.push(Number(numero));
    }
    const cliente = (parametros.get('cliente') || '').trim();
    if (cliente) {
        condicoes.push('(c.nome LIKE ? OR c.nome_fantasia LIKE ? OR CAST(c.id AS TEXT) = ?)');
        valores.push('%' + cliente + '%', '%' + cliente + '%', cliente);
    }
    if (parametros.get('vendedor_id')) {
        condicoes.push('p.vendedor_id = ?');
        valores.push(Number(parametros.get('vendedor_id')));
    }
    const status = parametros.get('status');
    if (status) {
        const lista = status.split(',');
        if (lista.some(s => !['rascunho', 'pendente', 'liberado', 'em_separacao', 'faturado', 'cancelado'].includes(s))) {
            falhar('Status de pedido inválido.');
        }
        condicoes.push(`p.status IN (${lista.map(() => '?').join(', ')})`);
        valores.push(...lista);
    }
    const inicio = parametros.get('inicio');
    const fim = parametros.get('fim');
    if ((inicio && !dataValida(inicio)) || (fim && !dataValida(fim))) falhar('Período inválido.');
    if (inicio) { condicoes.push('p.data_emissao >= ?'); valores.push(inicio); }
    if (fim) { condicoes.push('p.data_emissao <= ?'); valores.push(fim); }
    if (parametros.get('sem_carga') === '1') {
        condicoes.push(`NOT EXISTS (SELECT 1 FROM carga_pedidos cp JOIN cargas cg ON cg.id = cp.carga_id
            WHERE cp.pedido_id = p.id AND cp.ativo = 1 AND cg.status <> 'cancelada')`);
    }
    const filtro = ' WHERE ' + condicoes.join(' AND ');
    const juncao = ` FROM pedidos p JOIN clientes c ON c.id = p.cliente_id JOIN vendedores v ON v.id = p.vendedor_id
        JOIN planos_pagamento pl ON pl.id = p.plano_pagamento_id`;
    const { limite, deslocamento } = paginacao(parametros);
    const total = db.prepare('SELECT COUNT(*) AS total' + juncao + filtro).get(...valores).total;
    const colunas = { numero: 'p.id', emissao: 'p.data_emissao', cliente: 'c.nome', total: 'p.total_centavos', status: 'p.status' };
    const ordem = parametros.get('ordem') ? ordenacao(parametros, colunas, 'numero') : ' ORDER BY p.id DESC';
    const itens = db.prepare(`SELECT p.id, p.data_emissao, p.previsao_entrega, p.status, p.total_centavos,
        p.cliente_id, c.nome AS cliente, v.nome AS vendedor, pl.descricao AS plano_pagamento,
        (SELECT COUNT(*) FROM pedido_itens i WHERE i.pedido_id = p.id) AS total_itens,
        (SELECT c.id FROM carga_pedidos cp JOIN cargas c ON c.id = cp.carga_id
            WHERE cp.pedido_id = p.id AND cp.ativo = 1 AND c.status <> 'cancelada' LIMIT 1) AS carga_id` + juncao + filtro + ordem +
        ' LIMIT ? OFFSET ?').all(...valores, limite, deslocamento);
    return { itens, total };
}

// Rotina 316: cria o pedido em rascunho e, se solicitado, confirma na mesma transação.
function criar(dados) {
    return transacao(db, () => {
        const cabecalho = validarCabecalho(dados);
        const itens = calcularItens(dados.itens);
        const r = db.prepare(`INSERT INTO pedidos (cliente_id, filial_id, vendedor_id, plano_pagamento_id,
            forma_pagamento, data_emissao, previsao_entrega, observacoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
            cabecalho.cliente_id, cabecalho.filial_id, cabecalho.vendedor_id, cabecalho.plano_pagamento_id,
            cabecalho.forma_pagamento, cabecalho.data_emissao, cabecalho.previsao_entrega, cabecalho.observacoes);
        const id = Number(r.lastInsertRowid);
        gravarItens(id, itens);
        if (dados.confirmar === true) confirmarInterno(id);
        return obter(id);
    });
}

// Rotina 336: altera pedido em rascunho ou pendente, refazendo as reservas de forma atômica.
function editar(id, dados) {
    return transacao(db, () => {
        const pedido = pedidoBase(id);
        if (!statusEditaveis.includes(pedido.status)) {
            falhar(`Pedido com status "${pedido.status}" não pode ser alterado.`, 409);
        }
        const cabecalho = validarCabecalho(dados);
        const itens = calcularItens(dados.itens);
        if (pedido.status === 'pendente') liberarReservas(itensDoPedido(id));
        db.prepare(`UPDATE pedidos SET cliente_id = ?, filial_id = ?, vendedor_id = ?, plano_pagamento_id = ?,
            forma_pagamento = ?, data_emissao = ?, previsao_entrega = ?, observacoes = ? WHERE id = ?`).run(
            cabecalho.cliente_id, cabecalho.filial_id, cabecalho.vendedor_id, cabecalho.plano_pagamento_id,
            cabecalho.forma_pagamento, cabecalho.data_emissao, cabecalho.previsao_entrega, cabecalho.observacoes, id);
        gravarItens(id, itens);
        if (pedido.status === 'pendente') reservarItens(itens);
        return obter(id);
    });
}

// Confirma um rascunho: reserva o estoque e muda para pendente (uso interno em transação).
function confirmarInterno(id) {
    const pedido = pedidoBase(id);
    if (pedido.status !== 'rascunho') falhar('Somente pedidos em rascunho podem ser confirmados.', 409);
    const itens = itensDoPedido(id);
    if (!itens.length) falhar('Pedido sem produtos não pode ser confirmado.');
    reservarItens(itens);
    db.prepare(`UPDATE pedidos SET status = 'pendente', atualizado_em = datetime('now', 'localtime') WHERE id = ?`).run(id);
}

function confirmar(id) {
    return transacao(db, () => {
        confirmarInterno(id);
        return obter(id);
    });
}

// Libera o pedido para expedição/faturamento após conferir cliente e limite de crédito.
function liberar(id) {
    return transacao(db, () => {
        const pedido = pedidoBase(id);
        if (pedido.status !== 'pendente') falhar('Somente pedidos pendentes podem ser liberados.', 409);
        const cliente = db.prepare('SELECT * FROM clientes WHERE id = ?').get(pedido.cliente_id);
        if (!cliente.ativo) falhar('Cliente inativo. Pedido não pode ser liberado.', 409);
        const plano = db.prepare('SELECT * FROM planos_pagamento WHERE id = ?').get(pedido.plano_pagamento_id);
        if (plano.prazo_dias > 0) {
            const utilizado = db.prepare(`SELECT COALESCE(SUM(total_centavos), 0) AS total FROM pedidos
                WHERE cliente_id = ? AND status IN ('liberado', 'em_separacao')`).get(cliente.id).total;
            if (utilizado + pedido.total_centavos > cliente.limite_credito_centavos) {
                const disponivel = Math.max(cliente.limite_credito_centavos - utilizado, 0);
                falhar(`Limite de crédito excedido. Disponível: R$ ${(disponivel / 100).toFixed(2).replace('.', ',')}.`, 409);
            }
        }
        db.prepare(`UPDATE pedidos SET status = 'liberado', atualizado_em = datetime('now', 'localtime') WHERE id = ?`).run(id);
        return obter(id);
    });
}

// Cancela pedidos não faturados e devolve as reservas ao estoque disponível.
function cancelar(id) {
    return transacao(db, () => {
        const pedido = pedidoBase(id);
        if (pedido.status === 'faturado') falhar('Pedido faturado não pode ser cancelado.', 409);
        if (pedido.status === 'cancelado') falhar('Pedido já está cancelado.', 409);
        const carga = cargaAtiva(id);
        if (carga) falhar(`Pedido está na carga ${carga.id}. Cancele a carga antes de cancelar o pedido.`, 409);
        if (statusComReserva.includes(pedido.status)) liberarReservas(itensDoPedido(id));
        db.prepare(`UPDATE pedidos SET status = 'cancelado', atualizado_em = datetime('now', 'localtime') WHERE id = ?`).run(id);
        return obter(id);
    });
}

module.exports = {
    listar, obter, criar, editar, confirmar, liberar, cancelar,
    pedidoBase, itensDoPedido, cargaAtiva, liberarReservas, formasPagamento, descontoMaximo
};

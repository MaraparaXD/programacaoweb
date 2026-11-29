const db = require('./banco');
const { falhar, inteiro, textoObrigatorio, textoOpcional, dataValida, hoje, transacao, paginacao, ordenacao } = require('./util');
const pedidos = require('./pedidos');
const estoque = require('./estoque');

// Registra recebimentos, cargas e faturamentos como operações atômicas.
function criarRecebimento(dados) {
    return transacao(db, () => {
        if (!inteiro(dados.fornecedor_id, 1) || !db.prepare('SELECT id FROM fornecedores WHERE id = ? AND ativo = 1').get(dados.fornecedor_id)) falhar('Selecione um fornecedor ativo.');
        const documento = textoObrigatorio(dados.documento, 'o documento de referência', 40);
        if (db.prepare('SELECT id FROM recebimentos WHERE fornecedor_id = ? AND documento = ?').get(dados.fornecedor_id, documento)) {
            falhar('Já existe um recebimento para este fornecedor e documento.', 409);
        }
        const data = dados.data_recebimento || hoje();
        if (!dataValida(data)) falhar('Informe uma data de recebimento válida.');
        if (!Array.isArray(dados.itens) || !dados.itens.length || dados.itens.length > 100) falhar('Adicione de 1 a 100 produtos ao recebimento.');
        const usados = new Set();
        let total = 0;
        const itens = dados.itens.map(item => {
            if (!item || !inteiro(item.produto_id, 1) || usados.has(item.produto_id)) falhar('Produto inválido ou repetido no recebimento.');
            usados.add(item.produto_id);
            if (!inteiro(item.quantidade, 1, 100000) || !inteiro(item.custo_unitario_centavos, 0)) falhar('Quantidade ou custo inválido no recebimento.');
            const produto = db.prepare('SELECT id, nome, ativo FROM produtos WHERE id = ?').get(item.produto_id);
            if (!produto || !produto.ativo) falhar('Produto inexistente ou inativo.');
            const valor = item.quantidade * item.custo_unitario_centavos;
            if (!Number.isSafeInteger(valor)) falhar('Valor do recebimento excede o limite permitido.');
            total += valor;
            return { ...item, produto, valor };
        });
        if (!Number.isSafeInteger(total)) falhar('Valor do recebimento excede o limite permitido.');
        const r = db.prepare(`INSERT INTO recebimentos (fornecedor_id, documento, data_recebimento, observacoes, total_centavos)
            VALUES (?, ?, ?, ?, ?)`).run(dados.fornecedor_id, documento, data, textoOpcional(dados.observacoes, 'observações', 500), total);
        const id = Number(r.lastInsertRowid);
        const inserir = db.prepare(`INSERT INTO recebimento_itens (recebimento_id, produto_id, quantidade, custo_unitario_centavos, total_centavos)
            VALUES (?, ?, ?, ?, ?)`);
        for (const item of itens) inserir.run(id, item.produto_id, item.quantidade, item.custo_unitario_centavos, item.valor);
        if (dados.confirmar === true) confirmarRecebimentoInterno(id);
        return obterRecebimento(id);
    });
}

function obterRecebimento(id) {
    const recebimento = db.prepare(`SELECT r.*, f.razao_social AS fornecedor FROM recebimentos r
        JOIN fornecedores f ON f.id = r.fornecedor_id WHERE r.id = ?`).get(id);
    if (!recebimento) falhar('Recebimento não encontrado.', 404);
    recebimento.itens = db.prepare(`SELECT i.*, p.nome AS produto, p.unidade FROM recebimento_itens i
        JOIN produtos p ON p.id = i.produto_id WHERE i.recebimento_id = ?`).all(id);
    return recebimento;
}

function confirmarRecebimentoInterno(id) {
    const recebimento = db.prepare('SELECT * FROM recebimentos WHERE id = ?').get(id);
    if (!recebimento) falhar('Recebimento não encontrado.', 404);
    if (recebimento.status !== 'pendente') falhar('Recebimento já confirmado.', 409);
    const itens = db.prepare('SELECT * FROM recebimento_itens WHERE recebimento_id = ?').all(id);
    for (const item of itens) {
        db.prepare('UPDATE produtos SET estoque = estoque + ?, custo_centavos = ? WHERE id = ?')
            .run(item.quantidade, item.custo_unitario_centavos, item.produto_id);
        estoque.registrarMovimento({ produto_id: item.produto_id, tipo: 'recebimento', quantidade: item.quantidade,
            preco_centavos: item.custo_unitario_centavos, valor_centavos: item.total_centavos,
            justificativa: `Recebimento ${id} - ${recebimento.documento}`, recebimento_id: id });
    }
    db.prepare(`UPDATE recebimentos SET status = 'confirmado', confirmado_em = datetime('now', 'localtime') WHERE id = ?`).run(id);
    return obterRecebimento(id);
}

function confirmarRecebimento(id) {
    return transacao(db, () => confirmarRecebimentoInterno(id));
}

function listarRecebimentos(parametros) {
    const { limite, deslocamento } = paginacao(parametros);
    return db.prepare(`SELECT r.*, f.razao_social AS fornecedor FROM recebimentos r JOIN fornecedores f ON f.id = r.fornecedor_id
        ORDER BY r.id DESC LIMIT ? OFFSET ?`).all(limite, deslocamento);
}

function listarCargas(parametros, filiaisPermitidas = null) {
    const { limite, deslocamento } = paginacao(parametros);
    let consulta = 'SELECT * FROM cargas';
    const valores = [];
    if (filiaisPermitidas !== null) {
        if (!filiaisPermitidas.length) consulta += ' WHERE 0=1';
        else {
            const lugares = filiaisPermitidas.map(() => '?').join(',');
            consulta += ` WHERE EXISTS (SELECT 1 FROM carga_pedidos cp JOIN pedidos p ON p.id=cp.pedido_id WHERE cp.carga_id=cargas.id)
                AND NOT EXISTS (SELECT 1 FROM carga_pedidos cp JOIN pedidos p ON p.id=cp.pedido_id WHERE cp.carga_id=cargas.id AND p.filial_id NOT IN (${lugares}))`;
            valores.push(...filiaisPermitidas);
        }
    }
    const cargas = db.prepare(consulta + ' ORDER BY id DESC LIMIT ? OFFSET ?').all(...valores, limite, deslocamento);
    for (const carga of cargas) carga.pedidos = db.prepare(`SELECT p.id, p.status, p.total_centavos, c.nome AS cliente
        FROM carga_pedidos cp JOIN pedidos p ON p.id = cp.pedido_id JOIN clientes c ON c.id = p.cliente_id
        WHERE cp.carga_id = ? ORDER BY p.id`).all(carga.id);
    return cargas;
}

function obterCarga(id, filiaisPermitidas = null) {
    const carga = db.prepare('SELECT * FROM cargas WHERE id = ?').get(id);
    if (!carga) falhar('Carga não encontrada.', 404);
    carga.pedidos = db.prepare(`SELECT p.id, p.status, p.total_centavos, c.nome AS cliente FROM carga_pedidos cp
        JOIN pedidos p ON p.id = cp.pedido_id JOIN clientes c ON c.id = p.cliente_id WHERE cp.carga_id = ?`).all(id);
    if (filiaisPermitidas !== null && (!carga.pedidos.length || carga.pedidos.some(pedido => {
        const filial = db.prepare('SELECT filial_id FROM pedidos WHERE id=?').get(pedido.id)?.filial_id;
        return !filiaisPermitidas.includes(filial);
    }))) falhar('Carga não encontrada.', 404);
    carga.produtos = db.prepare(`SELECT pr.id AS produto_id, pr.nome, pr.unidade, SUM(i.quantidade) AS quantidade
        FROM carga_pedidos cp JOIN pedido_itens i ON i.pedido_id = cp.pedido_id JOIN produtos pr ON pr.id = i.produto_id
        WHERE cp.carga_id = ? GROUP BY pr.id, pr.nome, pr.unidade ORDER BY pr.nome`).all(id);
    return carga;
}

function criarCarga(dados) {
    return transacao(db, () => {
        if (!Array.isArray(dados.pedido_ids) || !dados.pedido_ids.length) falhar('Selecione pelo menos um pedido liberado.');
        const ids = [...new Set(dados.pedido_ids)];
        if (ids.length !== dados.pedido_ids.length || ids.some(id => !inteiro(id, 1))) falhar('A lista de pedidos contém IDs inválidos ou repetidos.');
        const data = dados.data_prevista || hoje();
        if (!dataValida(data)) falhar('Informe uma data prevista válida.');
        const r = db.prepare(`INSERT INTO cargas (motorista, veiculo, placa, destino, data_prevista) VALUES (?, ?, ?, ?, ?)`)
            .run(textoObrigatorio(dados.motorista, 'o motorista'), textoObrigatorio(dados.veiculo, 'o veículo'),
                textoObrigatorio(dados.placa, 'a placa', 10).toUpperCase(), textoObrigatorio(dados.destino, 'o destino'), data);
        const cargaId = Number(r.lastInsertRowid);
        for (const pedidoId of ids) {
            const pedido = pedidos.pedidoBase(pedidoId);
            if (pedido.status !== 'liberado') falhar(`Pedido ${pedidoId} não está liberado.`, 409);
            if (pedidos.cargaAtiva(pedidoId)) falhar(`Pedido ${pedidoId} já pertence a uma carga ativa.`, 409);
            db.prepare('INSERT INTO carga_pedidos (carga_id, pedido_id) VALUES (?, ?)').run(cargaId, pedidoId);
        }
        return obterCarga(cargaId);
    });
}

function atualizarCarga(id, acao) {
    return transacao(db, () => {
        const carga = db.prepare('SELECT * FROM cargas WHERE id = ?').get(id);
        if (!carga) falhar('Carga não encontrada.', 404);
        if (acao === 'separar' && carga.status === 'aberta') {
            db.prepare(`UPDATE cargas SET status = 'em_separacao' WHERE id = ?`).run(id);
            db.prepare(`UPDATE pedidos SET status = 'em_separacao' WHERE id IN (SELECT pedido_id FROM carga_pedidos WHERE carga_id = ? AND ativo = 1) AND status = 'liberado'`).run(id);
        } else if (acao === 'conferir' && carga.status === 'em_separacao') {
            db.prepare(`UPDATE cargas SET status = 'conferida' WHERE id = ?`).run(id);
        } else if (acao === 'cancelar' && ['aberta', 'em_separacao'].includes(carga.status)) {
            db.prepare(`UPDATE carga_pedidos SET ativo = 0 WHERE carga_id = ?`).run(id);
            db.prepare(`UPDATE pedidos SET status = 'liberado' WHERE id IN (SELECT pedido_id FROM carga_pedidos WHERE carga_id = ?) AND status = 'em_separacao'`).run(id);
            db.prepare(`UPDATE cargas SET status = 'cancelada' WHERE id = ?`).run(id);
        } else falhar('Transição de status da carga não permitida.', 409);
        return obterCarga(id);
    });
}

function faturarPedidoInterno(pedidoId, cargaId = null) {
        const pedido = pedidos.pedidoBase(pedidoId);
        if (!['liberado', 'em_separacao'].includes(pedido.status)) falhar('Somente pedidos liberados podem ser faturados.', 409);
        const carga = pedidos.cargaAtiva(pedidoId);
        if (cargaId === null && carga) falhar('Pedido vinculado a uma carga ativa deve ser faturado pela carga.', 409);
        if (cargaId !== null && (!carga || carga.id !== cargaId || carga.status !== 'conferida')) falhar('A carga precisa estar conferida para faturar os pedidos.', 409);
        const itens = db.prepare('SELECT * FROM pedido_itens WHERE pedido_id = ?').all(pedidoId);
        if (!itens.length) falhar('Pedido sem itens não pode ser faturado.');
        for (const item of itens) {
            const p = db.prepare('SELECT estoque, estoque_reservado FROM produtos WHERE id = ?').get(item.produto_id);
            if (p.estoque < item.quantidade || p.estoque_reservado < item.quantidade) falhar('Estoque físico ou reserva inconsistente.', 409);
        }
        const r = db.prepare('INSERT INTO faturamentos (pedido_id, carga_id, comprovante, valor_centavos) VALUES (?, ?, ?, ?)')
            .run(pedidoId, cargaId, `CI-${String(pedidoId).padStart(6, '0')}`, pedido.total_centavos);
        for (const item of itens) {
            db.prepare('UPDATE produtos SET estoque = estoque - ?, estoque_reservado = estoque_reservado - ? WHERE id = ?')
                .run(item.quantidade, item.quantidade, item.produto_id);
            estoque.registrarMovimento({ produto_id: item.produto_id, tipo: 'faturamento', quantidade: item.quantidade,
                preco_centavos: item.preco_unitario_centavos, valor_centavos: item.total_centavos,
                justificativa: `Faturamento do pedido ${pedidoId}`, pedido_id: pedidoId });
        }
        db.prepare(`UPDATE pedidos SET status = 'faturado', atualizado_em = datetime('now', 'localtime') WHERE id = ?`).run(pedidoId);
        if (cargaId) {
            const pendentes = db.prepare(`SELECT COUNT(*) AS total FROM carga_pedidos cp JOIN pedidos p ON p.id = cp.pedido_id
                WHERE cp.carga_id = ? AND cp.ativo = 1 AND p.status <> 'faturado'`).get(cargaId).total;
            if (!pendentes) db.prepare(`UPDATE cargas SET status = 'faturada' WHERE id = ?`).run(cargaId);
        }
        return db.prepare('SELECT * FROM faturamentos WHERE id = ?').get(Number(r.lastInsertRowid));
}

function faturarPedido(pedidoId, cargaId = null) {
    return transacao(db, () => faturarPedidoInterno(pedidoId, cargaId));
}

function faturarCarga(id) {
    return transacao(db, () => {
        const carga = db.prepare('SELECT * FROM cargas WHERE id = ?').get(id);
        if (!carga || carga.status !== 'conferida') falhar('Somente cargas conferidas podem ser faturadas.', 409);
        const ids = db.prepare('SELECT pedido_id FROM carga_pedidos WHERE carga_id = ? AND ativo = 1 ORDER BY pedido_id').all(id);
        if (!ids.length) falhar('A carga não possui pedidos ativos.');
        const comprovantes = [];
        for (const item of ids) comprovantes.push(faturarPedidoInterno(item.pedido_id, id));
        db.prepare(`UPDATE cargas SET status = 'faturada' WHERE id = ?`).run(id);
        return { carga_id: id, faturamentos: comprovantes };
    });
}

function listarFaturamentos(parametros, filiaisPermitidas = null) {
    const { limite, deslocamento } = paginacao(parametros);
    const filtro = filiaisPermitidas === null ? '' : filiaisPermitidas.length ? `WHERE p.filial_id IN (${filiaisPermitidas.map(() => '?').join(',')})` : 'WHERE 0=1';
    return db.prepare(`SELECT f.*, p.cliente_id, c.nome AS cliente FROM faturamentos f
        JOIN pedidos p ON p.id = f.pedido_id JOIN clientes c ON c.id = p.cliente_id
        ${filtro} ORDER BY f.id DESC LIMIT ? OFFSET ?`).all(...(filiaisPermitidas || []), limite, deslocamento);
}

function obterFaturamento(id, filiaisPermitidas = null) {
    const faturamento = db.prepare(`SELECT f.*, p.cliente_id, c.nome AS cliente FROM faturamentos f
        JOIN pedidos p ON p.id = f.pedido_id JOIN clientes c ON c.id = p.cliente_id WHERE f.id = ?`).get(id);
    if (!faturamento) falhar('Faturamento não encontrado.', 404);
    if (filiaisPermitidas !== null && !filiaisPermitidas.includes(db.prepare('SELECT filial_id FROM pedidos WHERE id=?').get(faturamento.pedido_id).filial_id)) falhar('Faturamento não encontrado.', 404);
    faturamento.itens = db.prepare(`SELECT i.*, pr.nome AS produto, pr.unidade FROM pedido_itens i
        JOIN produtos pr ON pr.id = i.produto_id WHERE i.pedido_id = ?`).all(faturamento.pedido_id);
    return faturamento;
}

function relatorio(parametros, filiaisPermitidas = null) {
    const inicio = parametros.get('inicio') || '0000-01-01';
    const fim = parametros.get('fim') || '9999-12-31';
    if (!dataValida(inicio) || !dataValida(fim) || inicio > fim) falhar('Período inválido.');
    const escopo = filiaisPermitidas === null ? { sql: '1=1', valores: [] }
        : filiaisPermitidas.length ? { sql: `p.filial_id IN (${filiaisPermitidas.map(() => '?').join(',')})`, valores: filiaisPermitidas }
            : { sql: '1=0', valores: [] };
    const contagens = db.prepare(`SELECT (SELECT COUNT(*) FROM produtos) AS produtos,
        (SELECT COUNT(*) FROM clientes WHERE ativo = 1) AS clientes,
        (SELECT COUNT(*) FROM fornecedores WHERE ativo = 1) AS fornecedores,
        (SELECT COUNT(*) FROM pedidos p WHERE status = 'pendente' AND ${escopo.sql}) AS pedidos_pendentes,
        (SELECT COUNT(*) FROM pedidos p WHERE status = 'liberado' AND ${escopo.sql}) AS pedidos_liberados,
        (SELECT COUNT(*) FROM pedidos p WHERE status = 'faturado' AND data_emissao BETWEEN ? AND ? AND ${escopo.sql}) AS pedidos_faturados,
        (SELECT COALESCE(SUM(f.valor_centavos), 0) FROM faturamentos f JOIN pedidos p ON p.id=f.pedido_id WHERE date(f.data_faturamento) BETWEEN ? AND ? AND ${escopo.sql}) AS faturamento_centavos,
        (SELECT COUNT(*) FROM produtos WHERE estoque <= estoque_minimo) AS estoque_baixo,
        (SELECT COALESCE(SUM(estoque * custo_centavos), 0) FROM produtos) AS estoque_valor_centavos`).get(
        ...escopo.valores, ...escopo.valores, inicio, fim, ...escopo.valores, inicio, fim, ...escopo.valores);
    const vendas_categoria = db.prepare(`SELECT c.nome AS categoria, COALESCE(SUM(i.total_centavos), 0) AS valor_centavos
        FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id JOIN produtos pr ON pr.id = i.produto_id
        JOIN categorias c ON c.id = pr.categoria_id WHERE p.status = 'faturado' AND p.data_emissao BETWEEN ? AND ? AND ${escopo.sql}
        GROUP BY c.id ORDER BY valor_centavos DESC`).all(inicio, fim, ...escopo.valores);
    const mais_vendidos = db.prepare(`SELECT pr.id, pr.nome, SUM(i.quantidade) AS quantidade, SUM(i.total_centavos) AS valor_centavos
        FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id JOIN produtos pr ON pr.id = i.produto_id
        WHERE p.status = 'faturado' AND p.data_emissao BETWEEN ? AND ? AND ${escopo.sql} GROUP BY pr.id ORDER BY quantidade DESC LIMIT 10`).all(inicio, fim, ...escopo.valores);
    return { ...contagens, vendas_categoria, mais_vendidos };
}

module.exports = { criarRecebimento, obterRecebimento, confirmarRecebimento, listarRecebimentos,
    listarCargas, obterCarga, criarCarga, atualizarCarga, faturarPedido, faturarCarga, listarFaturamentos, obterFaturamento, relatorio };

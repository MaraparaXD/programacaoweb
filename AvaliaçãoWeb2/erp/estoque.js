const db = require('./banco');
const { obter } = require('./produtos');
const { falhar, inteiro, textoObrigatorio, paginacao, periodo, transacao } = require('./util');

// Tipos de movimentação que representam vendas (avulsas ou faturadas).
const tiposVenda = "('venda', 'faturamento')";

// Insere uma movimentação e devolve o registro gravado.
function registrarMovimento(dados) {
    const r = db.prepare(`INSERT INTO movimentacoes (produto_id, tipo, quantidade, preco_centavos, valor_centavos,
        justificativa, pedido_id, recebimento_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(dados.produto_id, dados.tipo,
        dados.quantidade, dados.preco_centavos, dados.valor_centavos ?? dados.quantidade * dados.preco_centavos,
        dados.justificativa ?? null, dados.pedido_id ?? null, dados.recebimento_id ?? null);
    return db.prepare('SELECT * FROM movimentacoes WHERE id = ?').get(Number(r.lastInsertRowid));
}

// Registra uma entrada ou venda avulsa e atualiza o saldo na mesma transação.
// A venda avulsa só pode usar o estoque disponível (físico menos reservado).
function movimentar(dados) {
    const { produto_id, tipo, quantidade } = dados;
    if (!inteiro(produto_id, 1)) falhar('Informe um produto válido.');
    if (!['entrada', 'venda'].includes(tipo)) falhar('Selecione entrada ou venda.');
    if (!inteiro(quantidade, 1)) falhar('Informe uma quantidade positiva.');
    return transacao(db, () => {
        const produto = obter(produto_id);
        if (tipo === 'venda' && !produto.ativo) falhar('Produto inativo não pode ser vendido.', 409);
        if (tipo === 'venda' && quantidade > produto.estoque_disponivel) {
            falhar(`Estoque insuficiente para a venda. Disponível: ${produto.estoque_disponivel}.`, 409);
        }
        const saldo = produto.estoque + (tipo === 'entrada' ? quantidade : -quantidade);
        if (!inteiro(saldo)) falhar('Limite de estoque excedido.');
        db.prepare('UPDATE produtos SET estoque = ? WHERE id = ?').run(saldo, produto_id);
        return registrarMovimento({ produto_id, tipo, quantidade, preco_centavos: produto.preco_centavos });
    });
}

// Rotina 1122: ajuste de entrada ou saída com justificativa obrigatória.
function ajustar(dados) {
    const { produto_id, tipo, quantidade } = dados;
    if (!inteiro(produto_id, 1)) falhar('Informe um produto válido.');
    if (!['entrada', 'saida'].includes(tipo)) falhar('Selecione ajuste de entrada ou de saída.');
    if (!inteiro(quantidade, 1)) falhar('Informe uma quantidade positiva.');
    const justificativa = textoObrigatorio(dados.justificativa, 'a justificativa do ajuste', 200);
    if (justificativa.length < 5) falhar('Descreva a justificativa com pelo menos 5 caracteres.');
    return transacao(db, () => {
        const produto = obter(produto_id);
        if (tipo === 'saida' && quantidade > produto.estoque_disponivel) {
            falhar(`Saída maior que o estoque disponível (${produto.estoque_disponivel}). ` +
                'Quantidades reservadas em pedidos não podem ser ajustadas.', 409);
        }
        const saldo = produto.estoque + (tipo === 'entrada' ? quantidade : -quantidade);
        if (!inteiro(saldo)) falhar('Limite de estoque excedido.');
        db.prepare('UPDATE produtos SET estoque = ? WHERE id = ?').run(saldo, produto_id);
        return registrarMovimento({
            produto_id, tipo: tipo === 'entrada' ? 'ajuste_entrada' : 'ajuste_saida', quantidade,
            preco_centavos: produto.custo_centavos, justificativa
        });
    });
}

// Lista o histórico com filtros opcionais de produto, tipo e período.
function listarMovimentacoes(parametros = new URLSearchParams()) {
    const condicoes = ['1 = 1'];
    const valores = [];
    if (parametros.get('produto_id')) {
        condicoes.push('m.produto_id = ?');
        valores.push(Number(parametros.get('produto_id')));
    }
    if (parametros.get('tipo')) {
        condicoes.push('m.tipo = ?');
        valores.push(parametros.get('tipo'));
    }
    if (parametros.get('inicio') || parametros.get('fim')) {
        const { inicio, fim } = periodo(parametros);
        condicoes.push('date(m.data) BETWEEN ? AND ?');
        valores.push(inicio, fim);
    }
    const filtro = ' WHERE ' + condicoes.join(' AND ');
    const { limite, deslocamento } = paginacao(parametros);
    const total = db.prepare('SELECT COUNT(*) AS total FROM movimentacoes m' + filtro).get(...valores).total;
    const itens = db.prepare(`SELECT m.*, p.nome AS produto, p.unidade FROM movimentacoes m
        JOIN produtos p ON p.id = m.produto_id${filtro} ORDER BY m.id DESC LIMIT ? OFFSET ?`)
        .all(...valores, limite, deslocamento);
    return { itens, total };
}

// Indicadores originais do painel, calculados por agregação no banco.
function resumo() {
    const estoque = db.prepare(`SELECT COUNT(*) AS produtos,
        COALESCE(SUM(estoque), 0) AS unidades,
        COALESCE(SUM(CASE WHEN estoque <= estoque_minimo THEN 1 ELSE 0 END), 0) AS estoque_baixo
        FROM produtos`).get();
    const vendas = db.prepare(`SELECT COALESCE(SUM(valor_centavos), 0) AS vendas_centavos
        FROM movimentacoes WHERE tipo IN ${tiposVenda}`).get();
    return { ...estoque, ...vendas };
}

module.exports = { movimentar, ajustar, listarMovimentacoes, resumo, registrarMovimento, tiposVenda };

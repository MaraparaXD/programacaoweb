const db = require('./banco');
const { falhar, inteiro, textoOpcional, ativo, paginacao, ordenacao } = require('./util');

// Consulta base com categoria, fornecedor e estoque disponível (físico - reservado).
const consulta = `SELECT p.*, c.nome AS categoria, f.nome_fantasia AS fornecedor,
    p.estoque - p.estoque_reservado AS estoque_disponivel
    FROM produtos p JOIN categorias c ON p.categoria_id = c.id
    LEFT JOIN fornecedores f ON f.id = p.fornecedor_id`;
const consultaSemCusto = `SELECT p.id,p.nome,p.categoria_id,p.preco_centavos,p.estoque,p.estoque_minimo,
    p.codigo_barras,p.fornecedor_id,p.unidade,p.estoque_reservado,p.ativo,c.nome AS categoria,f.nome_fantasia AS fornecedor,
    p.estoque-p.estoque_reservado AS estoque_disponivel FROM produtos p JOIN categorias c ON p.categoria_id=c.id
    LEFT JOIN fornecedores f ON f.id=p.fornecedor_id`;

// Unidades de medida aceitas no cadastro.
const unidades = ['UN', 'CX', 'PCT', 'FD', 'KG', 'LT', 'M', 'RL'];

// Colunas que podem ser usadas na ordenação da listagem.
const colunasOrdem = {
    codigo: 'p.id', nome: 'p.nome', categoria: 'c.nome', preco: 'p.preco_centavos',
    estoque: 'p.estoque', disponivel: 'estoque_disponivel'
};

// Valida os campos do produto e devolve os valores normalizados.
function validar(dados, cadastro) {
    const { nome, categoria_id, preco_centavos, estoque_minimo, estoque } = dados;
    if (typeof nome !== 'string' || !nome.trim() || nome.trim().length > 120) {
        falhar('Informe um nome de 1 a 120 caracteres.');
    }
    if (!inteiro(categoria_id, 1) || !db.prepare('SELECT id FROM categorias WHERE id = ?').get(categoria_id)) {
        falhar('Selecione uma categoria válida.');
    }
    if (!inteiro(preco_centavos, 1)) falhar('Informe um preço positivo em centavos.');
    if (!inteiro(estoque_minimo)) falhar('Informe um estoque mínimo válido.');
    if (cadastro && !inteiro(estoque)) falhar('Informe um estoque inicial válido.');

    const codigoBarras = textoOpcional(dados.codigo_barras, 'código de barras', 14);
    if (codigoBarras && !/^\d{8,14}$/.test(codigoBarras)) falhar('O código de barras deve ter de 8 a 14 dígitos.');
    const fornecedor = dados.fornecedor_id ?? null;
    if (fornecedor !== null && (!inteiro(fornecedor, 1) ||
        !db.prepare('SELECT id FROM fornecedores WHERE id = ?').get(fornecedor))) {
        falhar('Selecione um fornecedor válido.');
    }
    const unidade = dados.unidade ?? 'UN';
    if (!unidades.includes(unidade)) falhar('Selecione uma unidade de medida válida.');
    const custo = dados.custo_centavos ?? 0;
    if (!inteiro(custo)) falhar('Informe um preço de custo válido em centavos.');
    return {
        nome: nome.trim(), categoria_id, preco_centavos, estoque_minimo, codigo_barras: codigoBarras,
        fornecedor_id: fornecedor, unidade, custo_centavos: custo, ativo: ativo(dados.ativo)
    };
}

// Impede código de barras repetido com mensagem amigável.
function conferirCodigoBarras(codigo, id = 0) {
    if (codigo && db.prepare('SELECT id FROM produtos WHERE codigo_barras = ? AND id <> ?').get(codigo, id)) {
        falhar('Já existe um produto com este código de barras.', 409);
    }
}

// Lista produtos com busca por código, código de barras, nome ou categoria.
function listar(parametros = new URLSearchParams(), incluirCusto = true) {
    const busca = (parametros.get('busca') ?? parametros.get('nome') ?? '').trim();
    const termo = '%' + busca + '%';
    const condicoes = ['(p.nome LIKE ? OR c.nome LIKE ? OR p.codigo_barras LIKE ? OR CAST(p.id AS TEXT) = ?)'];
    const valores = [termo, termo, termo, busca];
    if (parametros.get('ativos') === '1') condicoes.push('p.ativo = 1');
    if (parametros.get('estoque_baixo') === '1') condicoes.push('p.estoque <= p.estoque_minimo');
    if (parametros.get('categoria_id')) {
        condicoes.push('p.categoria_id = ?');
        valores.push(Number(parametros.get('categoria_id')));
    }
    const filtro = ' WHERE ' + condicoes.join(' AND ');
    const { limite, deslocamento } = paginacao(parametros);
    const total = db.prepare(`SELECT COUNT(*) AS total FROM produtos p
        JOIN categorias c ON p.categoria_id = c.id${filtro}`).get(...valores).total;
    const itens = db.prepare((incluirCusto ? consulta : consultaSemCusto) + filtro + ordenacao(parametros, colunasOrdem, 'nome') + ' LIMIT ? OFFSET ?')
        .all(...valores, limite, deslocamento);
    return { itens, total };
}

// Retorna um produto ou informa que ele não existe.
function obter(id) {
    const produto = db.prepare(consulta + ' WHERE p.id = ?').get(id);
    if (!produto) falhar('Produto não encontrado.', 404);
    return produto;
}

// Detalhes do produto com as últimas movimentações e pedidos que reservam saldo.
function detalhar(id) {
    const produto = obter(id);
    produto.movimentacoes = db.prepare(`SELECT * FROM movimentacoes WHERE produto_id = ?
        ORDER BY id DESC LIMIT 10`).all(id);
    produto.reservas = db.prepare(`SELECT pe.id AS pedido_id, pe.status, i.quantidade, cl.nome AS cliente
        FROM pedido_itens i JOIN pedidos pe ON pe.id = i.pedido_id JOIN clientes cl ON cl.id = pe.cliente_id
        WHERE i.produto_id = ? AND pe.status IN ('pendente', 'liberado', 'em_separacao')
        ORDER BY pe.id`).all(id);
    return produto;
}

// Cadastra um produto e devolve o registro criado.
function cadastrar(dados) {
    const valores = validar(dados, true);
    conferirCodigoBarras(valores.codigo_barras);
    const resultado = db.prepare(`INSERT INTO produtos
        (nome, categoria_id, preco_centavos, estoque, estoque_minimo, codigo_barras, fornecedor_id, unidade, custo_centavos, ativo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(valores.nome, valores.categoria_id, valores.preco_centavos,
        dados.estoque, valores.estoque_minimo, valores.codigo_barras, valores.fornecedor_id, valores.unidade,
        valores.custo_centavos, valores.ativo);
    return obter(Number(resultado.lastInsertRowid));
}

// Altera o cadastro sem modificar o saldo; campos ausentes mantêm o valor atual.
function editar(id, dados) {
    const atual = obter(id);
    const completo = {
        codigo_barras: atual.codigo_barras, fornecedor_id: atual.fornecedor_id, unidade: atual.unidade,
        custo_centavos: atual.custo_centavos, ativo: atual.ativo === 1, ...dados
    };
    const valores = validar(completo, false);
    conferirCodigoBarras(valores.codigo_barras, id);
    if (!valores.ativo && atual.estoque_reservado > 0) {
        falhar('Produto possui estoque reservado em pedidos e não pode ser inativado.', 409);
    }
    db.prepare(`UPDATE produtos SET nome = ?, categoria_id = ?, preco_centavos = ?, estoque_minimo = ?,
        codigo_barras = ?, fornecedor_id = ?, unidade = ?, custo_centavos = ?, ativo = ? WHERE id = ?`).run(
        valores.nome, valores.categoria_id, valores.preco_centavos, valores.estoque_minimo, valores.codigo_barras,
        valores.fornecedor_id, valores.unidade, valores.custo_centavos, valores.ativo, id);
    return obter(id);
}

// Exclui um produto somente quando não possui histórico em movimentações, pedidos ou recebimentos.
function excluir(id) {
    obter(id);
    if (db.prepare('SELECT id FROM movimentacoes WHERE produto_id = ?').get(id)) {
        falhar('Produto possui movimentações e não pode ser excluído.', 409);
    }
    if (db.prepare('SELECT id FROM pedido_itens WHERE produto_id = ?').get(id) ||
        db.prepare('SELECT id FROM recebimento_itens WHERE produto_id = ?').get(id)) {
        falhar('Produto está vinculado a pedidos ou recebimentos e não pode ser excluído. Inative-o.', 409);
    }
    db.prepare('DELETE FROM produtos WHERE id = ?').run(id);
    return { mensagem: 'Produto excluído com sucesso.' };
}

module.exports = { listar, obter, detalhar, cadastrar, editar, excluir, falhar, inteiro, unidades };

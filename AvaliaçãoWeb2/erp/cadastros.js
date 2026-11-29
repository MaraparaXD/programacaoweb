const db = require('./banco');
const {
    falhar, inteiro, textoObrigatorio, textoOpcional, somenteDigitos, cpfValido, cnpjValido,
    emailOpcional, ufOpcional, ativo, paginacao, ordenacao
} = require('./util');

// Executa a contagem e a consulta paginada de uma listagem.
function listarPaginado(sqlBase, sqlContagem, filtro, valores, parametros, colunas, padrao) {
    const { limite, deslocamento } = paginacao(parametros);
    const total = db.prepare(sqlContagem + filtro).get(...valores).total;
    const itens = db.prepare(sqlBase + filtro + ordenacao(parametros, colunas, padrao) + ' LIMIT ? OFFSET ?')
        .all(...valores, limite, deslocamento);
    return { itens, total };
}

// Filtro de status comum às listagens (?status=ativo|inativo).
function filtroStatus(parametros, condicoes, alias) {
    if (parametros.get('status') === 'ativo') condicoes.push(`${alias}.ativo = 1`);
    if (parametros.get('status') === 'inativo') condicoes.push(`${alias}.ativo = 0`);
}

// ---------- Rotina 202 — Fornecedores ----------

function validarFornecedor(dados) {
    const cnpj = somenteDigitos(dados.cnpj);
    if (!cnpjValido(cnpj)) falhar('Informe um CNPJ válido.');
    return {
        razao_social: textoObrigatorio(dados.razao_social, 'a razão social'),
        nome_fantasia: textoOpcional(dados.nome_fantasia, 'nome fantasia'),
        cnpj,
        telefone: textoOpcional(dados.telefone, 'telefone', 20),
        email: emailOpcional(dados.email),
        endereco: textoOpcional(dados.endereco, 'endereço', 150),
        cidade: textoOpcional(dados.cidade, 'cidade', 80),
        uf: ufOpcional(dados.uf),
        ativo: ativo(dados.ativo)
    };
}

function listarFornecedores(parametros) {
    const busca = '%' + (parametros.get('busca') || '').trim() + '%';
    const condicoes = ['(f.razao_social LIKE ? OR f.nome_fantasia LIKE ? OR f.cnpj LIKE ? OR f.cidade LIKE ?)'];
    filtroStatus(parametros, condicoes, 'f');
    return listarPaginado(`SELECT f.*, (SELECT COUNT(*) FROM produtos p WHERE p.fornecedor_id = f.id) AS total_produtos
        FROM fornecedores f`, 'SELECT COUNT(*) AS total FROM fornecedores f', ' WHERE ' + condicoes.join(' AND '),
        [busca, busca, busca, busca], parametros,
        { codigo: 'f.id', razao_social: 'f.razao_social', cidade: 'f.cidade' }, 'razao_social');
}

function obterFornecedor(id) {
    const fornecedor = db.prepare('SELECT * FROM fornecedores WHERE id = ?').get(id);
    if (!fornecedor) falhar('Fornecedor não encontrado.', 404);
    fornecedor.produtos = db.prepare('SELECT id, nome, estoque FROM produtos WHERE fornecedor_id = ? ORDER BY nome').all(id);
    return fornecedor;
}

// Garante CNPJ único com mensagem clara antes de gravar.
function conferirUnico(tabela, coluna, valor, id, mensagem) {
    if (db.prepare(`SELECT id FROM ${tabela} WHERE ${coluna} = ? AND id <> ?`).get(valor, id)) falhar(mensagem, 409);
}

function cadastrarFornecedor(dados) {
    const v = validarFornecedor(dados);
    conferirUnico('fornecedores', 'cnpj', v.cnpj, 0, 'Já existe um fornecedor com este CNPJ.');
    const r = db.prepare(`INSERT INTO fornecedores (razao_social, nome_fantasia, cnpj, telefone, email, endereco, cidade, uf, ativo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(v.razao_social, v.nome_fantasia, v.cnpj, v.telefone, v.email,
        v.endereco, v.cidade, v.uf, v.ativo);
    return obterFornecedor(Number(r.lastInsertRowid));
}

function editarFornecedor(id, dados) {
    obterFornecedor(id);
    const v = validarFornecedor(dados);
    conferirUnico('fornecedores', 'cnpj', v.cnpj, id, 'Já existe um fornecedor com este CNPJ.');
    db.prepare(`UPDATE fornecedores SET razao_social = ?, nome_fantasia = ?, cnpj = ?, telefone = ?, email = ?,
        endereco = ?, cidade = ?, uf = ?, ativo = ? WHERE id = ?`).run(v.razao_social, v.nome_fantasia, v.cnpj,
        v.telefone, v.email, v.endereco, v.cidade, v.uf, v.ativo, id);
    return obterFornecedor(id);
}

function excluirFornecedor(id) {
    obterFornecedor(id);
    if (db.prepare('SELECT id FROM produtos WHERE fornecedor_id = ?').get(id) ||
        db.prepare('SELECT id FROM recebimentos WHERE fornecedor_id = ?').get(id)) {
        falhar('Fornecedor possui produtos ou recebimentos vinculados. Inative-o.', 409);
    }
    db.prepare('DELETE FROM fornecedores WHERE id = ?').run(id);
    return { mensagem: 'Fornecedor excluído com sucesso.' };
}

// ---------- Rotina 523 — Planos de pagamento ----------

function validarPlano(dados) {
    const codigo = textoObrigatorio(dados.codigo, 'o código', 10).toUpperCase();
    if (!inteiro(dados.parcelas, 1, 24)) falhar('Informe de 1 a 24 parcelas.');
    if (!inteiro(dados.prazo_dias, 0, 365)) falhar('Informe um prazo de 0 a 365 dias.');
    if (dados.parcelas > 1 && dados.prazo_dias === 0) falhar('Planos parcelados precisam de prazo entre parcelas.');
    return {
        codigo, descricao: textoObrigatorio(dados.descricao, 'a descrição', 60),
        parcelas: dados.parcelas, prazo_dias: dados.prazo_dias, ativo: ativo(dados.ativo)
    };
}

function listarPlanos(parametros) {
    const condicoes = ['1 = 1'];
    const valores = [];
    const busca = (parametros.get('busca') || '').trim();
    if (busca) {
        condicoes.push('(pl.codigo LIKE ? OR pl.descricao LIKE ?)');
        valores.push('%' + busca + '%', '%' + busca + '%');
    }
    filtroStatus(parametros, condicoes, 'pl');
    return listarPaginado('SELECT pl.* FROM planos_pagamento pl', 'SELECT COUNT(*) AS total FROM planos_pagamento pl',
        ' WHERE ' + condicoes.join(' AND '), valores, parametros,
        { codigo: 'pl.codigo', descricao: 'pl.descricao', prazo: 'pl.prazo_dias' }, 'prazo');
}

function obterPlano(id) {
    const plano = db.prepare('SELECT * FROM planos_pagamento WHERE id = ?').get(id);
    if (!plano) falhar('Plano de pagamento não encontrado.', 404);
    return plano;
}

function cadastrarPlano(dados) {
    const v = validarPlano(dados);
    conferirUnico('planos_pagamento', 'codigo', v.codigo, 0, 'Já existe um plano com este código.');
    const r = db.prepare(`INSERT INTO planos_pagamento (codigo, descricao, parcelas, prazo_dias, ativo)
        VALUES (?, ?, ?, ?, ?)`).run(v.codigo, v.descricao, v.parcelas, v.prazo_dias, v.ativo);
    return obterPlano(Number(r.lastInsertRowid));
}

function editarPlano(id, dados) {
    obterPlano(id);
    const v = validarPlano(dados);
    conferirUnico('planos_pagamento', 'codigo', v.codigo, id, 'Já existe um plano com este código.');
    db.prepare(`UPDATE planos_pagamento SET codigo = ?, descricao = ?, parcelas = ?, prazo_dias = ?, ativo = ?
        WHERE id = ?`).run(v.codigo, v.descricao, v.parcelas, v.prazo_dias, v.ativo, id);
    return obterPlano(id);
}

function excluirPlano(id) {
    obterPlano(id);
    if (db.prepare('SELECT id FROM clientes WHERE plano_pagamento_id = ?').get(id) ||
        db.prepare('SELECT id FROM pedidos WHERE plano_pagamento_id = ?').get(id)) {
        falhar('Plano utilizado por clientes ou pedidos. Inative-o.', 409);
    }
    db.prepare('DELETE FROM planos_pagamento WHERE id = ?').run(id);
    return { mensagem: 'Plano de pagamento excluído com sucesso.' };
}

// ---------- Rotina 302 — Clientes ----------

function validarCliente(dados) {
    if (!['F', 'J'].includes(dados.tipo_pessoa)) falhar('Selecione o tipo de pessoa (física ou jurídica).');
    const documento = somenteDigitos(dados.documento);
    if (dados.tipo_pessoa === 'F' && !cpfValido(documento)) falhar('Informe um CPF válido.');
    if (dados.tipo_pessoa === 'J' && !cnpjValido(documento)) falhar('Informe um CNPJ válido.');
    const cep = somenteDigitos(dados.cep || '');
    if (cep && cep.length !== 8) falhar('Informe um CEP com 8 dígitos.');
    const limite = dados.limite_credito_centavos ?? 0;
    if (!inteiro(limite)) falhar('Informe um limite de crédito válido em centavos.');
    const plano = dados.plano_pagamento_id ?? null;
    if (plano !== null && (!inteiro(plano, 1) || !db.prepare('SELECT id FROM planos_pagamento WHERE id = ?').get(plano))) {
        falhar('Selecione um plano de pagamento válido.');
    }
    return {
        nome: textoObrigatorio(dados.nome, 'o nome ou razão social'),
        nome_fantasia: textoOpcional(dados.nome_fantasia, 'nome fantasia'),
        tipo_pessoa: dados.tipo_pessoa, documento,
        telefone: textoOpcional(dados.telefone, 'telefone', 20),
        email: emailOpcional(dados.email),
        endereco: textoOpcional(dados.endereco, 'endereço', 150),
        numero: textoOpcional(dados.numero, 'número', 10),
        bairro: textoOpcional(dados.bairro, 'bairro', 80),
        cidade: textoOpcional(dados.cidade, 'cidade', 80),
        uf: ufOpcional(dados.uf), cep: cep || null,
        limite_credito_centavos: limite, plano_pagamento_id: plano, ativo: ativo(dados.ativo)
    };
}

function listarClientes(parametros) {
    const busca = (parametros.get('busca') || '').trim();
    const termo = '%' + busca + '%';
    const condicoes = ['(c.nome LIKE ? OR c.nome_fantasia LIKE ? OR c.documento LIKE ? OR c.cidade LIKE ? OR CAST(c.id AS TEXT) = ?)'];
    filtroStatus(parametros, condicoes, 'c');
    return listarPaginado(`SELECT c.*, pl.descricao AS plano_pagamento FROM clientes c
        LEFT JOIN planos_pagamento pl ON pl.id = c.plano_pagamento_id`, 'SELECT COUNT(*) AS total FROM clientes c',
        ' WHERE ' + condicoes.join(' AND '), [termo, termo, termo, termo, busca], parametros,
        { codigo: 'c.id', nome: 'c.nome', cidade: 'c.cidade', limite: 'c.limite_credito_centavos' }, 'nome');
}

// Cliente com plano padrão, crédito em aberto e últimos pedidos.
function obterCliente(id) {
    const cliente = db.prepare(`SELECT c.*, pl.descricao AS plano_pagamento FROM clientes c
        LEFT JOIN planos_pagamento pl ON pl.id = c.plano_pagamento_id WHERE c.id = ?`).get(id);
    if (!cliente) falhar('Cliente não encontrado.', 404);
    cliente.credito_utilizado_centavos = db.prepare(`SELECT COALESCE(SUM(total_centavos), 0) AS total FROM pedidos
        WHERE cliente_id = ? AND status IN ('liberado', 'em_separacao')`).get(id).total;
    cliente.pedidos = db.prepare(`SELECT id, data_emissao, status, total_centavos FROM pedidos
        WHERE cliente_id = ? ORDER BY id DESC LIMIT 10`).all(id);
    return cliente;
}

function cadastrarCliente(dados) {
    const v = validarCliente(dados);
    conferirUnico('clientes', 'documento', v.documento, 0, 'Já existe um cliente com este CPF/CNPJ.');
    const r = db.prepare(`INSERT INTO clientes (nome, nome_fantasia, tipo_pessoa, documento, telefone, email, endereco,
        numero, bairro, cidade, uf, cep, limite_credito_centavos, plano_pagamento_id, ativo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(v.nome, v.nome_fantasia, v.tipo_pessoa, v.documento,
        v.telefone, v.email, v.endereco, v.numero, v.bairro, v.cidade, v.uf, v.cep, v.limite_credito_centavos,
        v.plano_pagamento_id, v.ativo);
    return obterCliente(Number(r.lastInsertRowid));
}

function editarCliente(id, dados) {
    obterCliente(id);
    const v = validarCliente(dados);
    conferirUnico('clientes', 'documento', v.documento, id, 'Já existe um cliente com este CPF/CNPJ.');
    db.prepare(`UPDATE clientes SET nome = ?, nome_fantasia = ?, tipo_pessoa = ?, documento = ?, telefone = ?, email = ?,
        endereco = ?, numero = ?, bairro = ?, cidade = ?, uf = ?, cep = ?, limite_credito_centavos = ?,
        plano_pagamento_id = ?, ativo = ? WHERE id = ?`).run(v.nome, v.nome_fantasia, v.tipo_pessoa, v.documento,
        v.telefone, v.email, v.endereco, v.numero, v.bairro, v.cidade, v.uf, v.cep, v.limite_credito_centavos,
        v.plano_pagamento_id, v.ativo, id);
    return obterCliente(id);
}

// Clientes com pedidos não podem ser excluídos; devem ser inativados.
function excluirCliente(id) {
    obterCliente(id);
    if (db.prepare('SELECT id FROM pedidos WHERE cliente_id = ?').get(id)) {
        falhar('Cliente possui histórico de pedidos e não pode ser excluído. Inative-o.', 409);
    }
    db.prepare('DELETE FROM clientes WHERE id = ?').run(id);
    return { mensagem: 'Cliente excluído com sucesso.' };
}

// Altera somente o status (ativo/inativo) do cliente.
function alterarStatusCliente(id, dados) {
    obterCliente(id);
    db.prepare('UPDATE clientes SET ativo = ? WHERE id = ?').run(ativo(dados.ativo), id);
    return obterCliente(id);
}

// ---------- Tabelas de apoio ----------

function listarVendedores() {
    return db.prepare('SELECT * FROM vendedores ORDER BY nome').all();
}

function listarFiliais() {
    return db.prepare('SELECT * FROM filiais ORDER BY id').all();
}

module.exports = {
    listarFornecedores, obterFornecedor, cadastrarFornecedor, editarFornecedor, excluirFornecedor,
    listarPlanos, obterPlano, cadastrarPlano, editarPlano, excluirPlano,
    listarClientes, obterCliente, cadastrarCliente, editarCliente, excluirCliente, alterarStatusCliente,
    listarVendedores, listarFiliais
};

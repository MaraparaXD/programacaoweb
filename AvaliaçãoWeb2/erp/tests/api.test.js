const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync, readFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const acesso = require('../acesso');

// Inicia o servidor em uma porta livre, usando um banco de teste isolado.
async function iniciarServidor(caminho) {
    const processo = spawn(process.execPath, ['servidor.js'], {
        cwd: join(__dirname, '..'),
        env: { ...process.env, ERP_BANCO: caminho, PORT: '0' }
    });
    const endereco = await new Promise((resolve, reject) => {
        processo.once('error', reject);
        processo.once('exit', codigo => reject(new Error('Servidor saiu: ' + codigo)));
        processo.stdout.on('data', trecho => {
            const url = trecho.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
            if (url) resolve(url[0]);
        });
    });
    return { processo, endereco };
}

// Encerra o processo para verificar a persistência em uma nova execução.
async function parar(servidor) {
    if (servidor && servidor.processo.exitCode === null && servidor.processo.signalCode === null) {
        const fim = once(servidor.processo, 'exit');
        servidor.processo.kill();
        await fim;
    }
}

// Executa uma requisição e verifica o status e o retorno JSON.
async function chamar(base, rota, status, metodo = 'GET', dados) {
    const opcoes = { method: metodo };
    if (dados !== undefined) {
        opcoes.headers = { 'Content-Type': 'application/json' };
        opcoes.body = JSON.stringify(dados);
    }
    const resposta = await fetch(base + '/api' + rota, opcoes);
    assert.equal(resposta.status, status);
    assert.match(resposta.headers.get('content-type'), /application\/json/);
    return resposta.json();
}

test('Rotas comerciais são classificadas para futura verificação central de permissões', () => {
    assert.deepEqual(acesso.contextoDaRota('PUT', '/api/pedidos/12'), {
        modulo: 'pedidos', acao: 'editar', metodo: 'PUT', caminho: '/api/pedidos/12'
    });
    assert.deepEqual(acesso.contextoDaRota('POST', '/api/cargas/5/conferir'), {
        modulo: 'cargas', acao: 'conferir', metodo: 'POST', caminho: '/api/cargas/5/conferir'
    });
    assert.equal(acesso.contextoDaRota('DELETE', '/api/clientes/3').acao, 'excluir');
});

test('API completa: CRUD, filtros, estoque, erros e persistência', { timeout: 20000 }, async t => {
    const pasta = mkdtempSync(join(tmpdir(), 'mini-erp-'));
    const caminho = join(pasta, 'teste.sqlite');
    let servidor;
    try {
        servidor = await iniciarServidor(caminho);
        let base = servidor.endereco;
        let id;
        let produtosIniciais;
        let movimentosIniciais;
        let vendasIniciais;
        const dados = { nome: 'Produto de teste', categoria_id: 1, preco_centavos: 1234, estoque: 10, estoque_minimo: 2 };
        await t.test('Página, dados iniciais e categorias', async () => {
            for (const rota of ['/', '/style.css', '/app.js']) {
                assert.equal((await fetch(base + rota)).status, 200);
            }
            produtosIniciais = (await chamar(base, '/produtos', 200)).length;
            assert.ok(produtosIniciais >= 10);
            assert.ok((await chamar(base, '/categorias', 200)).length >= 3);
            movimentosIniciais = (await chamar(base, '/movimentacoes', 200)).length;
            vendasIniciais = (await chamar(base, '/relatorio', 200)).vendas_centavos;
        });
        await t.test('Cadastro, leitura, filtro e edição', async () => {
            const criado = await chamar(base, '/produtos', 201, 'POST', dados);
            id = criado.id;
            assert.equal((await chamar(base, '/produtos/' + id, 200)).estoque, 10);
            assert.equal((await chamar(base, '/produtos?nome=Produto%20de%20teste', 200)).length, 1);
            const alterado = await chamar(base, '/produtos/' + id, 200, 'PUT', { ...dados, nome: 'Produto alterado', estoque: 999 });
            assert.equal(alterado.nome, 'Produto alterado');
            assert.equal(alterado.estoque, 10);
        });
        await t.test('Campos vazios, categoria inválida e JSON malformado', async () => {
            await chamar(base, '/produtos', 400, 'POST', { ...dados, nome: ' ' });
            await chamar(base, '/produtos', 400, 'POST', { ...dados, categoria_id: 99 });
            await chamar(base, '/produtos', 400, 'POST', null);
            const resposta = await fetch(base + '/api/produtos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
            assert.equal(resposta.status, 400);
            await chamar(base, '/produtos/9999', 404);
            assert.equal((await chamar(base, '/produtos', 200)).length, produtosIniciais + 1);
        });
        await t.test('Venda, entrada, relatório e proteção do estoque', async () => {
            await chamar(base, '/movimentacoes', 201, 'POST', { produto_id: id, tipo: 'venda', quantidade: 3 });
            await chamar(base, '/movimentacoes', 409, 'POST', { produto_id: id, tipo: 'venda', quantidade: 8 });
            assert.equal((await chamar(base, '/produtos/' + id, 200)).estoque, 7);
            await chamar(base, '/movimentacoes', 201, 'POST', { produto_id: id, tipo: 'entrada', quantidade: 2 });
            assert.equal((await chamar(base, '/produtos/' + id, 200)).estoque, 9);
            assert.equal((await chamar(base, '/movimentacoes', 200)).length, movimentosIniciais + 2);
            assert.equal((await chamar(base, '/relatorio', 200)).vendas_centavos, vendasIniciais + 3702);
            await chamar(base, '/produtos/' + id, 409, 'DELETE');
        });
        await t.test('Exclusão de produto sem movimentações', async () => {
            const temporario = await chamar(base, '/produtos', 201, 'POST', dados);
            await chamar(base, '/produtos/' + temporario.id, 200, 'DELETE');
            await chamar(base, '/produtos/' + temporario.id, 404);
        });
        await t.test('Reinício mantém dados e não duplica registros iniciais', async () => {
            await parar(servidor);
            servidor = await iniciarServidor(caminho);
            base = servidor.endereco;
            const produto = await chamar(base, '/produtos/' + id, 200);
            assert.equal(produto.nome, 'Produto alterado');
            assert.equal(produto.estoque, 9);
            assert.equal((await chamar(base, '/produtos', 200)).length, produtosIniciais + 1);
            assert.equal((await chamar(base, '/movimentacoes', 200)).length, movimentosIniciais + 2);
        });
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
});

test('ERP: recebimento, pedido, carga e faturamento com reservas', { timeout: 20000 }, async t => {
    const pasta = mkdtempSync(join(tmpdir(), 'mini-erp-operacoes-'));
    let servidor;
    try {
        servidor = await iniciarServidor(join(pasta, 'teste.sqlite'));
        const base = servidor.endereco;
        const produto = (await chamar(base, '/produtos', 200)).find(p => p.id === 1);

        await t.test('Recebimento atualiza saldo uma única vez', async () => {
            const saldo = (await chamar(base, '/produtos/1', 200)).estoque;
            const recebido = await chamar(base, '/recebimentos', 201, 'POST', {
                fornecedor_id: 1, documento: 'TESTE-001', itens: [{ produto_id: 1, quantidade: 3, custo_unitario_centavos: 1200 }]
            });
            assert.equal((await chamar(base, `/recebimentos/${recebido.id}`, 200)).itens.length, 1);
            await chamar(base, '/recebimentos/' + recebido.id + '/confirmar', 200, 'POST', {});
            await chamar(base, '/recebimentos/' + recebido.id + '/confirmar', 409, 'POST', {});
            await chamar(base, '/recebimentos', 409, 'POST', {
                fornecedor_id: 1, documento: 'TESTE-001', itens: [{ produto_id: 1, quantidade: 3, custo_unitario_centavos: 1200 }]
            });
            assert.equal((await chamar(base, '/produtos/1', 200)).estoque, saldo + 3);
        });

        let pedidoId;
        let cargaId;
        await t.test('Pedido confirmado reserva, carga conferida fatura uma vez', async () => {
            const pedido = await chamar(base, '/pedidos', 201, 'POST', {
                cliente_id: 4, filial_id: 1, vendedor_id: 1, plano_pagamento_id: 1, forma_pagamento: 'dinheiro',
                itens: [{ produto_id: produto.id, quantidade: 2, desconto_percentual: 10 }]
            });
            pedidoId = pedido.id;
            assert.equal(pedido.total_centavos, 3402);
            await chamar(base, `/pedidos/${pedidoId}/confirmar`, 200, 'POST', {});
            assert.equal((await chamar(base, '/produtos/1', 200)).estoque_reservado, 2);
            const editado = await chamar(base, `/pedidos/${pedidoId}`, 200, 'PUT', {
                cliente_id: 4, filial_id: 1, vendedor_id: 1, plano_pagamento_id: 1, forma_pagamento: 'dinheiro',
                itens: [{ produto_id: 1, quantidade: 3, desconto_percentual: 10 }]
            });
            assert.equal(editado.total_centavos, 5103);
            assert.equal((await chamar(base, '/produtos/1', 200)).estoque_reservado, 3);
            await chamar(base, `/pedidos/${pedidoId}/liberar`, 200, 'POST', {});
            const carga = await chamar(base, '/cargas', 201, 'POST', {
                motorista: 'Motorista teste', veiculo: 'Van', placa: 'ABC1D23', destino: 'Santarém',
                pedido_ids: [pedidoId]
            });
            cargaId = carga.id;
            await chamar(base, '/cargas', 409, 'POST', {
                motorista: 'Motorista teste', veiculo: 'Van', placa: 'ABC1D23', destino: 'Santarém', pedido_ids: [pedidoId]
            });
            await chamar(base, `/cargas/${cargaId}/separar`, 200, 'POST', {});
            await chamar(base, `/cargas/${cargaId}/conferir`, 200, 'POST', {});
            const faturamento = await chamar(base, `/cargas/${cargaId}/faturar`, 200, 'POST', {});
            assert.equal(faturamento.faturamentos.length, 1);
            assert.equal((await chamar(base, `/faturamentos/${faturamento.faturamentos[0].id}`, 200)).itens.length, 1);
            assert.equal((await chamar(base, '/pedidos/' + pedidoId, 200)).status, 'faturado');
            assert.equal((await chamar(base, '/produtos/1', 200)).estoque_reservado, 0);
            assert.equal((await chamar(base, `/pedidos/${pedidoId}/faturar`, 409, 'POST', {})).erro !== undefined, true);
        });
        await t.test('Estoque insuficiente reverte todas as reservas do pedido', async () => {
            const antes = (await chamar(base, '/produtos/1', 200)).estoque_reservado;
            const pedido = await chamar(base, '/pedidos', 201, 'POST', {
                cliente_id: 4, filial_id: 1, vendedor_id: 1, plano_pagamento_id: 1, forma_pagamento: 'dinheiro',
                itens: [{ produto_id: 1, quantidade: 1 }, { produto_id: 6, quantidade: 100000 }]
            });
            await chamar(base, `/pedidos/${pedido.id}/confirmar`, 409, 'POST', {});
            assert.equal((await chamar(base, '/produtos/1', 200)).estoque_reservado, antes);
            assert.equal((await chamar(base, `/pedidos/${pedido.id}`, 200)).status, 'rascunho');
        });
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
});

test('ERP: cadastros, validações e paginação', { timeout: 20000 }, async t => {
    const pasta = mkdtempSync(join(tmpdir(), 'mini-erp-cadastros-'));
    let servidor;
    try {
        servidor = await iniciarServidor(join(pasta, 'teste.sqlite'));
        const base = servidor.endereco;
        await t.test('Cliente e fornecedor podem ser criados, editados e excluídos', async () => {
            const cliente = await chamar(base, '/clientes', 201, 'POST', {
                nome: 'Cliente temporário', tipo_pessoa: 'F', documento: '52998224725', cidade: 'Santarém'
            });
            await chamar(base, `/clientes/${cliente.id}`, 200, 'PUT', {
                nome: 'Cliente atualizado', tipo_pessoa: 'F', documento: '52998224725', ativo: false
            });
            assert.equal((await chamar(base, `/clientes/${cliente.id}`, 200)).nome, 'Cliente atualizado');
            await chamar(base, `/clientes/${cliente.id}`, 200, 'DELETE');
            const fornecedor = await chamar(base, '/fornecedores', 201, 'POST', {
                razao_social: 'Fornecedor temporário Ltda', cnpj: '11222333000181'
            });
            await chamar(base, `/fornecedores/${fornecedor.id}`, 200, 'PUT', {
                razao_social: 'Fornecedor atualizado Ltda', cnpj: '11222333000181'
            });
            await chamar(base, `/fornecedores/${fornecedor.id}`, 200, 'DELETE');
            await chamar(base, '/clientes?pagina=1&limite=2', 200);
        });
        await t.test('Planos de pagamento validam e persistem condições', async () => {
            const plano = await chamar(base, '/planos-pagamento', 201, 'POST', {
                codigo: '45D', descricao: '45 dias', parcelas: 1, prazo_dias: 45
            });
            assert.equal(plano.prazo_dias, 45);
            await chamar(base, `/planos-pagamento/${plano.id}`, 200, 'PUT', {
                codigo: '45D', descricao: '45 dias atualizado', parcelas: 1, prazo_dias: 45
            });
            await chamar(base, '/planos-pagamento', 400, 'POST', {
                codigo: 'ERRO', descricao: 'Plano inválido', parcelas: 0, prazo_dias: 0
            });
        });
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
});

test('Migração atualiza banco da etapa anterior preservando seus produtos', { timeout: 20000 }, async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'mini-erp-migracao-'));
    const caminho = join(pasta, 'legado.sqlite');
    let servidor;
    try {
        const db = new DatabaseSync(caminho);
        db.exec(readFileSync(join(__dirname, '..', 'banco', 'schema.sql'), 'utf8'));
        db.exec(readFileSync(join(__dirname, '..', 'banco', 'dados.sql'), 'utf8'));
        db.exec('PRAGMA user_version = 1');
        db.close();
        servidor = await iniciarServidor(caminho);
        const base = servidor.endereco;
        const produto = await chamar(base, '/produtos/1', 200);
        assert.equal(produto.nome, 'Caderno universitário');
        assert.ok((await chamar(base, '/produtos', 200)).length >= 10);
        const verificador = new DatabaseSync(caminho, { readOnly: true });
        assert.equal(verificador.prepare('PRAGMA user_version').get().user_version, 2);
        verificador.close();
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
});

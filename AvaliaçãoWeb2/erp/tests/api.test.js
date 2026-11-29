const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync, readFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const acesso = require('../acesso');
const auth = require('../auth');
const sessoes = new Map();
const senhasPorBanco = new Map();

// Inicia o servidor em uma porta livre, usando um banco de teste isolado.
async function iniciarServidor(caminho) {
    const senhaAdmin = senhasPorBanco.get(caminho) || randomBytes(24).toString('base64url');
    senhasPorBanco.set(caminho, senhaAdmin);
    const processo = spawn(process.execPath, ['servidor.js'], {
        cwd: join(__dirname, '..'),
        env: { ...process.env, ERP_BANCO: caminho, PORT: '0', ADMIN_USERNAME: 'adm', ADMIN_PASSWORD: senhaAdmin }
    });
    const endereco = await new Promise((resolve, reject) => {
        processo.once('error', reject);
        processo.once('exit', codigo => reject(new Error('Servidor saiu: ' + codigo)));
        processo.stdout.on('data', trecho => {
            const url = trecho.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
            if (url) resolve(url[0]);
        });
    });
    const respostaLogin = await fetch(endereco + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'adm', senha: senhaAdmin }) });
    if (respostaLogin.status !== 200) { processo.kill(); throw new Error('Login administrativo do teste falhou.'); }
    const cookies = respostaLogin.headers.getSetCookie().map(item => item.split(';')[0]);
    const sessao = { cookie: cookies.join('; '), csrf: cookies.find(item => item.startsWith('erp_csrf='))?.split('=')[1] };
    sessoes.set(endereco, sessao);
    return { processo, endereco, senhaAdmin };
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
    const sessao = sessoes.get(base);
    const opcoes = { method: metodo, headers: { Cookie: sessao.cookie } };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(metodo)) opcoes.headers['X-CSRF-Token'] = decodeURIComponent(sessao.csrf || '');
    if (dados !== undefined) {
        opcoes.headers['Content-Type'] = 'application/json';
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

test('Opções de rotina respeitam RBAC, filiais e campos mínimos dos seletores', { timeout: 20000 }, async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'mini-erp-opcoes-'));
    let servidor;
    try {
        servidor = await iniciarServidor(join(pasta, 'opcoes.sqlite'));
        const base = servidor.endereco;
        assert.equal((await fetch(base + '/api/opcoes/901')).status, 401);
        const opcoesPedido = await chamar(base, '/opcoes/316?busca=Mouse', 200);
        assert.ok(opcoesPedido.produtos.length > 0);
        assert.ok(opcoesPedido.produtos.every(produto => produto.nome.includes('Mouse')));
        assert.deepEqual(Object.keys(opcoesPedido.produtos[0]).sort(), ['estoque_disponivel', 'id', 'nome', 'preco_centavos', 'unidade']);
        assert.ok(opcoesPedido.filiais.length >= 2);
        const buscaInvalida = await chamar(base, '/opcoes/316?busca=' + encodeURIComponent("' OR 1=1 --"), 200);
        assert.equal(buscaInvalida.produtos.length, 0);
        const perfis = await chamar(base, '/admin/perfis', 200);
        const perfil = perfis.find(item => item.codigo === 'logistica');
        const conta = await chamar(base, '/admin/usuarios', 201, 'POST', { nome: 'Logística teste', usuario: 'logistica_opcoes', perfil_id: perfil.id, filiais: [1] });
        const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: conta.usuario, senha: conta.senha_temporaria }) });
        assert.equal(login.status, 200);
        const cookies = login.headers.getSetCookie().map(item => item.split(';')[0]);
        const cabecalhos = { Cookie: cookies.join('; '), 'X-CSRF-Token': decodeURIComponent(cookies.find(item => item.startsWith('erp_csrf=')).slice('erp_csrf='.length)), 'Content-Type': 'application/json' };
        const troca = await fetch(base + '/api/auth/senha', { method: 'POST', headers: cabecalhos, body: JSON.stringify({ senha_atual: conta.senha_temporaria, senha_nova: randomBytes(24).toString('base64url') }) });
        assert.equal(troca.status, 200);
        const resposta = await fetch(base + '/api/opcoes/901', { headers: cabecalhos });
        assert.equal(resposta.status, 200);
        const opcoes = await resposta.json();
        assert.ok(opcoes.pedidos.some(item => item.id === 5));
        assert.ok(!opcoes.pedidos.some(item => item.id === 2));
        assert.ok(opcoes.pedidos.length <= 100);
        assert.deepEqual(Object.keys(opcoes.pedidos[0]).sort(), ['cliente', 'id', 'total_centavos']);
        const referencias = await fetch(base + '/api/opcoes/203', { headers: cabecalhos });
        assert.equal(referencias.status, 200);
        const produtos = await referencias.json();
        assert.deepEqual(Object.keys(produtos.fornecedores[0]).sort(), ['id', 'nome']);
        for (const rota of ['/fornecedores', '/admin/usuarios', '/opcoes/316', '/opcoes/1301']) {
            assert.equal((await fetch(base + '/api' + rota, { headers: cabecalhos })).status, 403);
        }
        for (const rota of ['/opcoes/202', '/opcoes/528']) {
            assert.equal((await fetch(base + '/api' + rota, { headers: cabecalhos })).status, 404);
        }
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
});

test('IAM: login, CSRF, senha inicial, RBAC, logout e proteção do último administrador', { timeout: 20000 }, async t => {
    const pasta = mkdtempSync(join(tmpdir(), 'mini-erp-iam-'));
    let servidor;
    try {
        servidor = await iniciarServidor(join(pasta, 'iam.sqlite'));
        const { endereco: base, senhaAdmin } = servidor;
        await t.test('API exige sessão e rejeita senha incorreta', async () => {
            const semSessao = await fetch(base + '/api/produtos');
            assert.equal(semSessao.status, 401);
            const falha = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'adm', senha: randomBytes(16).toString('hex') }) });
            assert.equal(falha.status, 401);
            assert.equal((await falha.json()).erro, 'Usuário ou senha inválidos.');
        });
        await t.test('Último administrador não pode ser desativado', async () => {
            const administradores = await chamar(base, '/admin/usuarios?busca=adm', 200);
            await chamar(base, `/admin/usuarios/${administradores[0].id}`, 409, 'PUT', { ...administradores[0], ativo: false });
        });
        await t.test('Senha temporária exige troca e as permissões bloqueiam administração', async () => {
            const pedidoFilialUm = await chamar(base, '/pedidos', 201, 'POST', {
                cliente_id: 4, filial_id: 1, vendedor_id: 1, plano_pagamento_id: 1, forma_pagamento: 'dinheiro',
                itens: [{ produto_id: 1, quantidade: 1 }]
            });
            const perfis = await chamar(base, '/admin/perfis', 200);
            const perfilVendedor = perfis.find(perfil => perfil.codigo === 'vendedor');
            const novo = await chamar(base, '/admin/usuarios', 201, 'POST', { nome: 'Conta de teste', usuario: 'teste_vendedor', perfil_id: perfilVendedor.id, filiais: [2] });
            const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'teste_vendedor', senha: novo.senha_temporaria }) });
            assert.equal(login.status, 200);
            const dadosLogin = await login.json();
            assert.equal(dadosLogin.troca_senha, true);
            const cookies = login.headers.getSetCookie().map(item => item.split(';')[0]);
            const cookie = cookies.join('; ');
            const csrf = decodeURIComponent(cookies.find(item => item.startsWith('erp_csrf=')).split('=')[1]);
            const bloqueado = await fetch(base + '/api/produtos', { headers: { Cookie: cookie } });
            assert.equal(bloqueado.status, 403);
            const troca = await fetch(base + '/api/auth/senha', { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ senha_atual: novo.senha_temporaria, senha_nova: 'NovaSenhaLocal-2026!' }) });
            assert.equal(troca.status, 200);
            const negado = await fetch(base + '/api/admin/usuarios', { headers: { Cookie: cookie } });
            assert.equal(negado.status, 403);
            const custo = await fetch(base + '/api/produtos/1', { headers: { Cookie: cookie } });
            assert.equal(custo.status, 200);
            assert.equal(Object.hasOwn(await custo.json(), 'custo_centavos'), false);
            const listaProdutos = await fetch(base + '/api/produtos?pagina=1', { headers: { Cookie: cookie } });
            assert.equal(listaProdutos.status, 200);
            const produtosSemCusto = await listaProdutos.json();
            assert.ok(produtosSemCusto.itens.length > 0);
            assert.equal(Object.hasOwn(produtosSemCusto.itens[0], 'custo_centavos'), false);
            assert.equal(typeof produtosSemCusto.itens[0].categoria, 'string');
            const pedidoAlheio = await fetch(base + `/api/pedidos/${pedidoFilialUm.id}`, { headers: { Cookie: cookie } });
            assert.equal(pedidoAlheio.status, 404);
            const listaPedidos = await fetch(base + '/api/pedidos', { headers: { Cookie: cookie } });
            assert.equal((await listaPedidos.json()).itens.some(item => item.id === pedidoFilialUm.id), false);
            const confirmarSemPermissao = await fetch(base + '/api/pedidos', { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente_id: 4, filial_id: 2, vendedor_id: 1, plano_pagamento_id: 1, forma_pagamento: 'dinheiro', confirmar: true, itens: [{ produto_id: 1, quantidade: 1 }] }) });
            assert.equal(confirmarSemPermissao.status, 403);
            const pedidoOutraFilial = await fetch(base + '/api/pedidos', { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente_id: 4, filial_id: 1, vendedor_id: 1, plano_pagamento_id: 1, forma_pagamento: 'dinheiro', itens: [{ produto_id: 1, quantidade: 1 }] }) });
            assert.equal(pedidoOutraFilial.status, 404);
            const semCsrf = await fetch(base + '/api/admin/perfis', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ nome: 'Inválido' }) });
            assert.equal(semCsrf.status, 403);
            const logout = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: '{}' });
            assert.equal(logout.status, 200);
            assert.equal((await (await fetch(base + '/api/auth/session', { headers: { Cookie: cookie } })).json()).autenticado, false);
        });
        assert.ok(senhaAdmin.length >= 12);
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
});

test('IAM: clonagem independente, perfil inativo, negação individual e expiração', { timeout: 20000 }, async t => {
    const pasta = mkdtempSync(join(tmpdir(), 'mini-erp-iam-regras-'));
    const caminho = join(pasta, 'iam.sqlite');
    let servidor;
    try {
        servidor = await iniciarServidor(caminho);
        const base = servidor.endereco;
        const perfis = await chamar(base, '/admin/perfis', 200);
        const perfilConsulta = perfis.find(perfil => perfil.codigo === 'consulta');
        const matrizConsulta = await chamar(base, `/admin/perfis/${perfilConsulta.id}/permissoes`, 200);
        const consultarProduto = matrizConsulta.find(item => item.codigo === 203 && item.acao === 'consultar');
        const perfilNovo = await chamar(base, '/admin/perfis', 201, 'POST', { nome: 'Consulta temporária' });
        await chamar(base, `/admin/permissoes/perfil/${perfilNovo.id}`, 200, 'PUT', { permissoes: [{ permissao_id: consultarProduto.permissao_id, permitido: true }] });
        const clone = await chamar(base, `/admin/perfis/${perfilNovo.id}/clonar`, 201, 'POST', { nome: 'Clone independente' });
        await chamar(base, `/admin/permissoes/perfil/${perfilNovo.id}`, 200, 'PUT', { permissoes: [{ permissao_id: consultarProduto.permissao_id, permitido: false }] });
        const matrizClone = await chamar(base, `/admin/perfis/${clone.id}/permissoes`, 200);
        assert.equal(matrizClone.find(item => item.permissao_id === consultarProduto.permissao_id).permitido, 1);

        const novo = await chamar(base, '/admin/usuarios', 201, 'POST', { nome: 'Conta restrita', usuario: 'conta_restrita', perfil_id: perfilConsulta.id });
        const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'conta_restrita', senha: novo.senha_temporaria }) });
        assert.equal(login.status, 200);
        const cookie = login.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
        const csrf = decodeURIComponent(login.headers.getSetCookie().find(item => item.startsWith('erp_csrf=')).split(';')[0].split('=')[1]);
        const troca = await fetch(base + '/api/auth/senha', { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ senha_atual: novo.senha_temporaria, senha_nova: 'SenhaNovaRestrita-2026!' }) });
        assert.equal(troca.status, 200);

        const usuarios = await chamar(base, '/admin/usuarios?busca=conta_restrita', 200);
        const id = usuarios[0].id;
        const matrizUsuario = await chamar(base, `/admin/usuarios/${id}/permissoes`, 200);
        const negar = matrizUsuario.find(item => item.codigo === 203 && item.acao === 'consultar');
        await chamar(base, `/admin/permissoes/usuario/${id}`, 200, 'PUT', { permissoes: [{ permissao_id: negar.permissao_id, permitido: false }] });
        const reLogin = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'conta_restrita', senha: 'SenhaNovaRestrita-2026!' }) });
        assert.equal(reLogin.status, 200);
        const cookieNovo = reLogin.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
        assert.equal((await fetch(base + '/api/produtos', { headers: { Cookie: cookieNovo } })).status, 403);

        const cloneUser = await chamar(base, '/admin/usuarios', 201, 'POST', { nome: 'Perfil inativo', usuario: 'perfil_inativo', perfil_id: clone.id });
        await chamar(base, `/admin/perfis/${clone.id}`, 200, 'PUT', { ...clone, ativo: false });
        const loginInativo = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'perfil_inativo', senha: cloneUser.senha_temporaria }) });
        assert.equal(loginInativo.status, 401);

        const usuarioDesativado = await chamar(base, '/admin/usuarios', 201, 'POST', { nome: 'Conta desativada', usuario: 'conta_desativada', perfil_id: perfilConsulta.id });
        const listaUsuarios = await chamar(base, '/admin/usuarios?busca=conta_desativada', 200);
        await chamar(base, `/admin/usuarios/${listaUsuarios[0].id}`, 200, 'PUT', { ...listaUsuarios[0], ativo: false });
        const loginDesativado = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'conta_desativada', senha: usuarioDesativado.senha_temporaria }) });
        assert.equal(loginDesativado.status, 401);

        const tok = decodeURIComponent(cookieNovo.split('; ').find(item => item.startsWith('erp_sessao=')).split('=')[1]);
        await parar(servidor);
        servidor = await iniciarServidor(caminho);
        const sessaoPersistida = await fetch(servidor.endereco + '/api/auth/session', { headers: { Cookie: cookieNovo } });
        assert.equal((await sessaoPersistida.json()).autenticado, true);
        const bancoTeste = new DatabaseSync(caminho);
        bancoTeste.prepare('UPDATE sessoes SET expira_em=0 WHERE token_hash=?').run(auth.hash(tok));
        bancoTeste.close();
        const sessaoExpirada = await fetch(servidor.endereco + '/api/auth/session', { headers: { Cookie: cookieNovo } });
        assert.equal((await sessaoExpirada.json()).autenticado, false);
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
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
            const sessao = sessoes.get(base);
            const resposta = await fetch(base + '/api/produtos', { method: 'POST', headers: { Cookie: sessao.cookie, 'X-CSRF-Token': decodeURIComponent(sessao.csrf), 'Content-Type': 'application/json' }, body: '{' });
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
        if (servidor) sessoes.delete(servidor.endereco);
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
        assert.equal(verificador.prepare('PRAGMA user_version').get().user_version, 4);
        verificador.close();
    } finally {
        await parar(servidor);
        rmSync(pasta, { recursive: true, force: true });
    }
});

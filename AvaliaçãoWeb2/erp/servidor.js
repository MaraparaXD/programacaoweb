const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { isIP } = require('node:net');
const db = require('./banco');
const produtos = require('./produtos');
const estoque = require('./estoque');
const cadastros = require('./cadastros');
const pedidos = require('./pedidos');
const operacoes = require('./operacoes');
const acesso = require('./acesso');
const auth = require('./auth');
auth.criarAdministradorInicial();

// Porta local compartilhada pela página e pela API.
const porta = Number(process.env.PORT || 3001);
const host = process.env.HOST || '127.0.0.1';

// Arquivos públicos permitidos, evitando acesso a arquivos privados.
const arquivos = {
    '/': ['index.html', 'text/html'],
    '/login': ['login.html', 'text/html'],
    '/login.html': ['login.html', 'text/html'],
    '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
    '/style.css': ['style.css', 'text/css'],
    '/app.js': ['app.js', 'application/javascript'],
    '/css/base.css': ['css/base.css', 'text/css'],
    '/css/layout.css': ['css/layout.css', 'text/css'],
    '/css/componentes.css': ['css/componentes.css', 'text/css'],
    '/css/login.css': ['css/login.css', 'text/css'],
    '/css/responsividade.css': ['css/responsividade.css', 'text/css'],
    '/js/app.js': ['js/app.js', 'application/javascript'],
    '/js/api.js': ['js/api.js', 'application/javascript'],
    '/js/rotas.js': ['js/rotas.js', 'application/javascript'],
    '/js/autenticacao.js': ['js/autenticacao.js', 'application/javascript'],
    '/js/componentes.js': ['js/componentes.js', 'application/javascript'],
    '/js/modulos/dashboard.js': ['js/modulos/dashboard.js', 'application/javascript'],
    '/js/modulos/cadastros.js': ['js/modulos/cadastros.js', 'application/javascript'],
    '/js/modulos/pedidos.js': ['js/modulos/pedidos.js', 'application/javascript'],
    '/js/modulos/estoque.js': ['js/modulos/estoque.js', 'application/javascript'],
    '/js/modulos/expedicao.js': ['js/modulos/expedicao.js', 'application/javascript'],
    '/js/modulos/faturamento.js': ['js/modulos/faturamento.js', 'application/javascript'],
    '/js/modulos/relatorios.js': ['js/modulos/relatorios.js', 'application/javascript'],
    '/js/modulos/iam.js': ['js/modulos/iam.js', 'application/javascript']
};

// Envia uma resposta JSON com o código HTTP informado.
function json(res, status, dados) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(dados));
}

function filiaisDoEscopo(usuario) {
    const atribuicoes = auth.filiaisDoUsuario(usuario.id);
    if (atribuicoes.length) return atribuicoes;
    return usuario.perfil_codigo === 'administrador' ? null : [];
}

function exigirFilial(usuario, filialId) {
    const escopo = filiaisDoEscopo(usuario);
    if (escopo !== null && !escopo.includes(Number(filialId))) produtos.falhar('Registro não encontrado.', 404);
}

// Fornece apenas referências necessárias à rotina autorizada, sem liberar outros módulos.
function opcoesDaRotina(rotina, parametros, usuario) {
    const resultado = {};
    if (rotina === 203) resultado.categorias = db.prepare('SELECT id,nome FROM categorias ORDER BY nome LIMIT 100').all();
    if ([203, 1301].includes(rotina)) {
        resultado.fornecedores = db.prepare(`SELECT id,COALESCE(NULLIF(nome_fantasia,''),razao_social) AS nome
            FROM fornecedores WHERE ativo=1 ORDER BY nome LIMIT 100`).all();
    }
    if ([302, 316, 336].includes(rotina)) {
        resultado.planos = db.prepare('SELECT id,descricao FROM planos_pagamento WHERE ativo=1 ORDER BY descricao LIMIT 100').all();
    }
    if ([316, 336].includes(rotina)) {
        resultado.clientes = db.prepare('SELECT id,nome,plano_pagamento_id FROM clientes WHERE ativo=1 ORDER BY nome LIMIT 100').all();
        resultado.vendedores = db.prepare('SELECT id,nome FROM vendedores WHERE ativo=1 ORDER BY nome LIMIT 100').all();
        const filiais = filiaisDoEscopo(usuario);
        const filtro = filiais === null ? '' : filiais.length ? ` AND id IN (${filiais.map(() => '?').join(',')})` : ' AND 0=1';
        resultado.filiais = db.prepare(`SELECT id,nome FROM filiais WHERE ativo=1${filtro} ORDER BY id LIMIT 100`).all(...(filiais || []));
    }
    if ([316, 336, 1122, 1301].includes(rotina)) {
        const busca = (parametros.get('busca') || '').trim();
        const termo = '%' + busca + '%';
        resultado.produtos = db.prepare(`SELECT id,nome,preco_centavos,estoque-estoque_reservado AS estoque_disponivel,unidade
            FROM produtos WHERE ativo=1 AND (nome LIKE ? OR codigo_barras LIKE ? OR CAST(id AS TEXT)=?)
            ORDER BY nome LIMIT 100`).all(termo, termo, busca);
    }
    if (rotina === 901) {
        const filtros = new URLSearchParams({ status: 'liberado', sem_carga: '1', pagina: '1', limite: '100' });
        resultado.pedidos = pedidos.listar(filtros, filiaisDoEscopo(usuario)).itens.map(({ id, cliente, total_centavos }) => ({ id, cliente, total_centavos }));
    }
    return resultado;
}

function podeConsultarDados(req, codigo, acao) {
    return auth.verificarPermissao(req, { rotina: codigo, acao, permissao: acao });
}

function semCusto(registro) {
    if (Array.isArray(registro)) return registro.map(semCusto);
    if (!registro || typeof registro !== 'object') return registro;
    const copia = { ...registro };
    delete copia.custo_centavos;
    if (Array.isArray(copia.itens)) copia.itens = copia.itens.map(semCusto);
    return copia;
}

function semValoresFinanceiros(relatorio) {
    const copia = { ...relatorio };
    for (const chave of ['vendas_centavos', 'faturamento_centavos', 'estoque_valor_centavos']) delete copia[chave];
    if (Array.isArray(copia.vendas_categoria)) copia.vendas_categoria = copia.vendas_categoria.map(({ valor_centavos, ...item }) => item);
    if (Array.isArray(copia.mais_vendidos)) copia.mais_vendidos = copia.mais_vendidos.map(({ valor_centavos, ...item }) => item);
    return copia;
}

// Recebe e valida um corpo JSON de até 64 KB.
async function lerJSON(req) {
    if (!(req.headers['content-type'] || '').includes('application/json')) {
        produtos.falhar('Envie os dados no formato JSON.', 415);
    }
    const partes = [];
    let tamanho = 0;
    let excedeu = false;
    for await (const trecho of req) {
        tamanho += trecho.length;
        if (tamanho > 65536) excedeu = true;
        if (!excedeu) partes.push(trecho);
    }
    if (excedeu) produtos.falhar('Requisição muito grande.', 413);
    let dados;
    try { dados = JSON.parse(Buffer.concat(partes).toString('utf8')); }
    catch { produtos.falhar('JSON inválido.'); }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
        produtos.falhar('Informe um objeto JSON.');
    }
    return dados;
}

// Direciona as requisições da API para as funções de negócio.
async function atenderAPI(req, res, url) {
    const { pathname, searchParams } = url;
    const metodo = req.method;
    if (pathname === '/api/auth/login' && metodo === 'POST') {
        const dados = await lerJSON(req);
        return json(res, 200, auth.entrar(req, res, dados.usuario, dados.senha));
    }
    if (pathname === '/api/auth/session' && metodo === 'GET') {
        const usuario = auth.autenticar(req);
        if (!usuario) return json(res, 200, { autenticado: false });
        const csrf = (req.headers.cookie || '').match(/(?:^|;\s*)erp_csrf=([^;]+)/)?.[1] || '';
        return json(res, 200, { autenticado: true, usuario: auth.resumo(usuario), csrf: decodeURIComponent(csrf) });
    }
    if (pathname === '/api/auth/logout' && metodo === 'POST') {
        auth.autenticar(req);
        auth.sair(req, res);
        return json(res, 200, { sucesso: true });
    }
    if (pathname === '/api/auth/senha' && metodo === 'POST') {
        const usuario = auth.autenticar(req);
        if (!usuario) produtos.falhar('Autenticação necessária.', 401);
        const dados = await lerJSON(req);
        auth.alterarSenha(usuario.id, dados.senha_atual, dados.senha_nova, req);
        return json(res, 200, { sucesso: true });
    }
    const usuarioAtual = auth.autenticar(req);
    if (!usuarioAtual) produtos.falhar('Autenticação necessária.', 401);
    if (usuarioAtual.troca_senha && pathname !== '/api/auth/senha') produtos.falhar('Altere a senha temporária antes de continuar.', 403);
    await acesso.autorizar(req, pathname);
    const rotaOpcoes = pathname.match(/^\/api\/opcoes\/(203|302|316|336|1122|1301|901)$/);
    if (rotaOpcoes && metodo === 'GET') return json(res, 200, opcoesDaRotina(Number(rotaOpcoes[1]), searchParams, usuarioAtual));
    if (pathname === '/api/admin/usuarios' && metodo === 'GET') return json(res, 200, auth.listarUsuarios(searchParams.get('busca') || ''));
    if (pathname === '/api/admin/usuarios' && metodo === 'POST') return json(res, 201, auth.usuarioSalvar(await lerJSON(req), 0, req));
    const adminUsuario = pathname.match(/^\/api\/admin\/usuarios\/(\d+)(?:\/(senha|sessoes|permissoes|filiais))?$/);
    if (adminUsuario) {
        const idUsuario = Number(adminUsuario[1]);
        if (adminUsuario[2] === 'senha' && metodo === 'POST') return json(res, 200, auth.redefinirSenha(idUsuario, req));
        if (adminUsuario[2] === 'sessoes' && metodo === 'DELETE') {
            db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id=? AND revogada_em IS NULL').run(Date.now(), idUsuario);
            auth.auditar(req.usuario.id, 'sessoes_revogadas', 'usuario', idUsuario, req);
            return json(res, 200, { sucesso: true });
        }
        if (adminUsuario[2] === 'permissoes' && metodo === 'GET') return json(res, 200, auth.matriz('usuario', idUsuario));
        if (adminUsuario[2] === 'filiais' && metodo === 'GET') return json(res, 200, { ids: auth.filiaisDoUsuario(idUsuario), filiais: cadastros.listarFiliais() });
        if (adminUsuario[2] === 'filiais' && metodo === 'PUT') {
            const dados = await lerJSON(req);
            if (!Array.isArray(dados.filiais) || dados.filiais.some(id => !Number.isInteger(Number(id)) || !db.prepare('SELECT id FROM filiais WHERE id=? AND ativo=1').get(Number(id)))) produtos.falhar('Informe uma lista válida de filiais.');
            db.exec('BEGIN IMMEDIATE');
            try {
                db.prepare('DELETE FROM usuario_filiais WHERE usuario_id=?').run(idUsuario);
                const inserir = db.prepare('INSERT INTO usuario_filiais(usuario_id,filial_id) VALUES(?,?)');
                for (const id of new Set(dados.filiais.map(Number))) inserir.run(idUsuario, id);
                db.exec('COMMIT');
            } catch (erro) { db.exec('ROLLBACK'); throw erro; }
            auth.auditar(req.usuario.id, 'escopo_filiais_alterado', 'usuario', idUsuario, req);
            return json(res, 200, auth.filiaisDoUsuario(idUsuario));
        }
        if (!adminUsuario[2] && metodo === 'PUT') return json(res, 200, auth.usuarioSalvar(await lerJSON(req), idUsuario, req));
    }
    if (pathname === '/api/admin/perfis' && metodo === 'GET') return json(res, 200, auth.perfis());
    if (pathname === '/api/admin/perfis' && metodo === 'POST') {
        const dados = await lerJSON(req);
        if (!String(dados.nome || '').trim()) produtos.falhar('Informe o nome do perfil.');
        const resultado = db.prepare('INSERT INTO perfis(codigo,nome,descricao) VALUES(?,?,?)').run(`custom_${Date.now()}`, dados.nome.trim(), dados.descricao || '');
        auth.auditar(req.usuario.id, 'perfil_criado', 'perfil', resultado.lastInsertRowid, req);
        return json(res, 201, db.prepare('SELECT * FROM perfis WHERE id=?').get(resultado.lastInsertRowid));
    }
    const perfilRota = pathname.match(/^\/api\/admin\/perfis\/(\d+)(?:\/(clonar|permissoes))?$/);
    if (perfilRota) {
        const perfilId = Number(perfilRota[1]);
        if (perfilRota[2] === 'permissoes' && metodo === 'GET') return json(res, 200, auth.matriz('perfil', perfilId));
        if (!perfilRota[2] && metodo === 'DELETE') {
            const perfil = db.prepare('SELECT * FROM perfis WHERE id=?').get(perfilId);
            if (!perfil) produtos.falhar('Perfil não encontrado.', 404);
            if (perfil.sistema) produtos.falhar('Perfis padrão não podem ser excluídos.', 409);
            if (db.prepare('SELECT COUNT(*) total FROM usuarios WHERE perfil_id=?').get(perfilId).total) produtos.falhar('O perfil possui usuários vinculados.', 409);
            db.prepare('DELETE FROM perfis WHERE id=?').run(perfilId);
            auth.auditar(req.usuario.id, 'perfil_excluido', 'perfil', perfilId, req);
            return json(res, 200, { sucesso: true });
        }
        if (perfilRota[2] === 'clonar' && metodo === 'POST') {
            const dados = await lerJSON(req);
            const original = db.prepare('SELECT * FROM perfis WHERE id=?').get(perfilId);
            if (!original) produtos.falhar('Perfil não encontrado.', 404);
            db.exec('BEGIN IMMEDIATE');
            try {
                const novo = db.prepare('INSERT INTO perfis(codigo,nome,descricao) VALUES(?,?,?)').run(`clone_${Date.now()}`, String(dados.nome || `${original.nome} cópia`).trim(), original.descricao);
                db.prepare(`INSERT INTO perfil_permissoes(perfil_id,permissao_id,permitido) SELECT ?,permissao_id,permitido FROM perfil_permissoes WHERE perfil_id=?`).run(novo.lastInsertRowid, perfilId);
                db.exec('COMMIT');
                auth.auditar(req.usuario.id, 'perfil_clonado', 'perfil', novo.lastInsertRowid, req);
                return json(res, 201, db.prepare('SELECT * FROM perfis WHERE id=?').get(novo.lastInsertRowid));
            } catch (erro) { db.exec('ROLLBACK'); throw erro; }
        }
        if (!perfilRota[2] && metodo === 'PUT') {
            const dados = await lerJSON(req);
            const perfil = db.prepare('SELECT * FROM perfis WHERE id=?').get(perfilId);
            if (!perfil) produtos.falhar('Perfil não encontrado.', 404);
            if (perfil.codigo === 'administrador' && dados.ativo === false) produtos.falhar('O perfil administrativo não pode ser desativado.', 409);
            db.prepare(`UPDATE perfis SET nome=?,descricao=?,ativo=?,atualizado_em=datetime('now','localtime') WHERE id=?`)
                .run(String(dados.nome || perfil.nome).trim(), dados.descricao ?? perfil.descricao, dados.ativo === false ? 0 : 1, perfilId);
            if (dados.ativo === false) db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id IN (SELECT id FROM usuarios WHERE perfil_id=?) AND revogada_em IS NULL').run(Date.now(), perfilId);
            auth.auditar(req.usuario.id, 'perfil_alterado', 'perfil', perfilId, req);
            return json(res, 200, db.prepare('SELECT * FROM perfis WHERE id=?').get(perfilId));
        }
    }
    if (pathname === '/api/admin/catalogo' && metodo === 'GET') return json(res, 200, auth.catalogo());
    const matrizRota = pathname.match(/^\/api\/admin\/permissoes\/(perfil|usuario)\/(\d+)$/);
    if (matrizRota && metodo === 'PUT') {
        const dados = await lerJSON(req);
        const alvo = matrizRota[1], idAlvo = Number(matrizRota[2]);
        if (alvo === 'usuario' && db.prepare("SELECT u.id FROM usuarios u JOIN perfis p ON p.id=u.perfil_id WHERE u.id=? AND p.codigo='administrador'").get(idAlvo)) produtos.falhar('As permissões individuais de administradores estão protegidas.', 409);
        if (alvo === 'perfil' && db.prepare("SELECT sistema FROM perfis WHERE id=? AND codigo='administrador'").get(idAlvo)?.sistema) produtos.falhar('As permissões do perfil administrativo estão protegidas.', 409);
        const permissoes = Array.isArray(dados.permissoes) ? dados.permissoes : [];
        const chave = alvo === 'perfil' ? 'perfil_id' : 'usuario_id';
        const tabela = alvo === 'perfil' ? 'perfil_permissoes' : 'usuario_permissoes';
        const gravar = db.prepare(`INSERT INTO ${tabela}(${chave},permissao_id,permitido) VALUES(?,?,?) ON CONFLICT(${chave},permissao_id) DO UPDATE SET permitido=excluded.permitido`);
        db.exec('BEGIN IMMEDIATE');
        try {
            for (const item of permissoes) {
                const idPermissao = Number(item.permissao_id), permitido = item.permitido === true || item.permitido === 1 ? 1 : 0;
                if (!db.prepare('SELECT id FROM permissoes WHERE id=?').get(idPermissao)) produtos.falhar('Permissão inválida.');
                gravar.run(idAlvo, idPermissao, permitido);
            }
            db.exec('COMMIT');
        } catch (erro) { db.exec('ROLLBACK'); throw erro; }
        if (alvo === 'perfil') db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id IN (SELECT id FROM usuarios WHERE perfil_id=?) AND revogada_em IS NULL').run(Date.now(), idAlvo);
        else db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id=? AND revogada_em IS NULL').run(Date.now(), idAlvo);
        auth.auditar(req.usuario.id, 'permissoes_alteradas', alvo, idAlvo, req);
        return json(res, 200, auth.matriz(alvo, idAlvo));
    }
    if (pathname === '/api/admin/auditoria' && metodo === 'GET') {
        const filtros = [], valores = [];
        for (const [campo, coluna] of [['usuario_id','usuario_id'],['operacao','operacao'],['resultado','resultado']]) if (searchParams.has(campo)) { filtros.push(`${coluna}=?`); valores.push(searchParams.get(campo)); }
        if (searchParams.has('inicio')) { filtros.push('criado_em>=?'); valores.push(searchParams.get('inicio')); }
        if (searchParams.has('fim')) { filtros.push("criado_em<?"); valores.push(searchParams.get('fim') + ' 23:59:59'); }
        return json(res, 200, db.prepare(`SELECT a.*,u.usuario FROM auditoria a LEFT JOIN usuarios u ON u.id=a.usuario_id ${filtros.length ? 'WHERE '+filtros.join(' AND ') : ''} ORDER BY a.id DESC LIMIT 500`).all(...valores));
    }
    const idTexto = pathname.match(/^\/api\/(clientes|fornecedores|planos-pagamento|pedidos|recebimentos|cargas|faturamentos)\/(\d+)$/);
    const id = idTexto ? Number(idTexto[2]) : 0;
    const colecoes = {
        clientes: {
            listar: () => cadastros.listarClientes(searchParams), obter: cadastros.obterCliente,
            criar: cadastros.cadastrarCliente, editar: cadastros.editarCliente, excluir: cadastros.excluirCliente
        },
        fornecedores: {
            listar: () => cadastros.listarFornecedores(searchParams), obter: cadastros.obterFornecedor,
            criar: cadastros.cadastrarFornecedor, editar: cadastros.editarFornecedor, excluir: cadastros.excluirFornecedor
        },
        'planos-pagamento': {
            listar: () => cadastros.listarPlanos(searchParams), obter: cadastros.obterPlano,
            criar: cadastros.cadastrarPlano, editar: cadastros.editarPlano, excluir: cadastros.excluirPlano
        }
    };
    if (pathname === '/api/dashboard' && metodo === 'GET') {
        const relatorio = operacoes.relatorio(searchParams, filiaisDoEscopo(usuarioAtual));
        return json(res, 200, podeConsultarDados(req, 700, 'consultar_financeiro') ? relatorio : semValoresFinanceiros(relatorio));
    }
    if (pathname === '/api/relatorio' && metodo === 'GET') {
        const relatorio = { ...estoque.resumo(), ...operacoes.relatorio(searchParams, filiaisDoEscopo(usuarioAtual)) };
        return json(res, 200, podeConsultarDados(req, 700, 'consultar_financeiro') ? relatorio : semValoresFinanceiros(relatorio));
    }
    for (const [nome, operacoesCadastro] of Object.entries(colecoes)) {
        if (pathname === `/api/${nome}`) {
            if (metodo === 'GET') {
                const resultado = operacoesCadastro.listar();
                return json(res, 200, searchParams.has('pagina') ? resultado : resultado.itens);
            }
            if (metodo === 'POST') return json(res, 201, operacoesCadastro.criar(await lerJSON(req)));
            return json(res, 405, { erro: 'Método não permitido.' });
        }
        if (idTexto && idTexto[1] === nome) {
            if (!produtos.inteiro(id, 1)) produtos.falhar('ID inválido.');
            if (metodo === 'GET') return json(res, 200, operacoesCadastro.obter(id));
            if (metodo === 'PUT') return json(res, 200, operacoesCadastro.editar(id, await lerJSON(req)));
            if (metodo === 'DELETE') return json(res, 200, operacoesCadastro.excluir(id));
        }
    }
    if (pathname === '/api/vendedores' && metodo === 'GET') return json(res, 200, cadastros.listarVendedores());
    if (pathname === '/api/filiais' && metodo === 'GET') return json(res, 200, cadastros.listarFiliais());
    if (pathname === '/api/clientes/status' && metodo === 'PATCH') return json(res, 200, cadastros.alterarStatusCliente(Number(searchParams.get('id')), await lerJSON(req)));
    if (pathname === '/api/pedidos') {
        if (metodo === 'GET') return json(res, 200, pedidos.listar(searchParams, filiaisDoEscopo(usuarioAtual)));
        if (metodo === 'POST') {
            const dados = await lerJSON(req);
            exigirFilial(usuarioAtual, dados.filial_id);
            if (dados.confirmar === true && !auth.verificarPermissao(req, { rotina: 336, permissao: 'confirmar' })) {
                produtos.falhar('Acesso não autorizado.', 403);
            }
            return json(res, 201, pedidos.criar(dados));
        }
    }
    if (idTexto && idTexto[1] === 'pedidos') {
        if (!produtos.inteiro(id, 1)) produtos.falhar('ID inválido.');
        const pedidoBase = db.prepare('SELECT filial_id FROM pedidos WHERE id=?').get(id);
        if (!pedidoBase) produtos.falhar('Pedido não encontrado.', 404);
        exigirFilial(usuarioAtual, pedidoBase.filial_id);
        if (metodo === 'GET') return json(res, 200, pedidos.obter(id, filiaisDoEscopo(usuarioAtual)));
        if (metodo === 'PUT') { const dados = await lerJSON(req); exigirFilial(usuarioAtual, dados.filial_id); return json(res, 200, pedidos.editar(id, dados)); }
    }
    const acaoPedido = pathname.match(/^\/api\/pedidos\/(\d+)\/(confirmar|liberar|cancelar|faturar)$/);
    if (acaoPedido && metodo === 'POST') {
        const pedidoId = Number(acaoPedido[1]);
        const pedidoBase = db.prepare('SELECT filial_id FROM pedidos WHERE id=?').get(pedidoId);
        if (!pedidoBase) produtos.falhar('Pedido não encontrado.', 404);
        exigirFilial(usuarioAtual, pedidoBase.filial_id);
        const resultado = acaoPedido[2] === 'confirmar' ? pedidos.confirmar(pedidoId)
            : acaoPedido[2] === 'liberar' ? pedidos.liberar(pedidoId)
                : acaoPedido[2] === 'cancelar' ? pedidos.cancelar(pedidoId) : operacoes.faturarPedido(pedidoId);
        return json(res, 200, resultado);
    }
    const statusCliente = pathname.match(/^\/api\/clientes\/(\d+)\/status$/);
    if (statusCliente && metodo === 'PATCH') return json(res, 200, cadastros.alterarStatusCliente(Number(statusCliente[1]), await lerJSON(req)));
    if (pathname === '/api/recebimentos') {
        if (metodo === 'GET') return json(res, 200, operacoes.listarRecebimentos(searchParams));
        if (metodo === 'POST') {
            const dados = await lerJSON(req);
            if (dados.confirmar === true && !auth.verificarPermissao(req, { rotina: 1301, permissao: 'confirmar' })) {
                produtos.falhar('Acesso não autorizado.', 403);
            }
            return json(res, 201, operacoes.criarRecebimento(dados));
        }
    }
    if (idTexto && idTexto[1] === 'recebimentos' && metodo === 'GET') return json(res, 200, operacoes.obterRecebimento(id));
    const acaoRecebimento = pathname.match(/^\/api\/recebimentos\/(\d+)\/confirmar$/);
    if (acaoRecebimento && metodo === 'POST') return json(res, 200, operacoes.confirmarRecebimento(Number(acaoRecebimento[1])));
    if (pathname === '/api/cargas') {
        if (metodo === 'GET') return json(res, 200, operacoes.listarCargas(searchParams, filiaisDoEscopo(usuarioAtual)));
        if (metodo === 'POST') {
            const dados = await lerJSON(req);
            if (!Array.isArray(dados.pedido_ids)) produtos.falhar('Informe pedidos para a carga.');
            for (const pedidoId of dados.pedido_ids) {
                const pedido = db.prepare('SELECT filial_id FROM pedidos WHERE id=?').get(Number(pedidoId));
                if (!pedido) produtos.falhar('Pedido não encontrado.', 404);
                exigirFilial(usuarioAtual, pedido.filial_id);
            }
            return json(res, 201, operacoes.criarCarga(dados));
        }
    }
    if (idTexto && idTexto[1] === 'cargas' && metodo === 'GET') return json(res, 200, operacoes.obterCarga(id, filiaisDoEscopo(usuarioAtual)));
    const acaoCarga = pathname.match(/^\/api\/cargas\/(\d+)\/(separar|conferir|cancelar|faturar)$/);
    if (acaoCarga && metodo === 'POST') {
        const cargaId = Number(acaoCarga[1]);
        operacoes.obterCarga(cargaId, filiaisDoEscopo(usuarioAtual));
        return json(res, 200, acaoCarga[2] === 'faturar'
            ? operacoes.faturarCarga(cargaId) : operacoes.atualizarCarga(cargaId, acaoCarga[2]));
    }
    if (pathname === '/api/faturamentos' && metodo === 'GET') return json(res, 200, operacoes.listarFaturamentos(searchParams, filiaisDoEscopo(usuarioAtual)));
    if (idTexto && idTexto[1] === 'faturamentos' && metodo === 'GET') return json(res, 200, operacoes.obterFaturamento(id, filiaisDoEscopo(usuarioAtual)));
    if (pathname === '/api/produtos') {
        if (metodo === 'GET') {
            const resultado = produtos.listar(searchParams, podeConsultarDados(req, 131, 'consultar_custos'));
            const dados = searchParams.has('pagina') ? resultado : resultado.itens;
            return json(res, 200, podeConsultarDados(req, 131, 'consultar_custos') ? dados : semCusto(dados));
        }
        if (metodo === 'POST') { const dados = await lerJSON(req); if (!podeConsultarDados(req, 131, 'consultar_custos')) delete dados.custo_centavos; const criado = produtos.cadastrar(dados); return json(res, 201, podeConsultarDados(req, 131, 'consultar_custos') ? criado : semCusto(criado)); }
        return json(res, 405, { erro: 'Método não permitido.' });
    }
    const rotaProduto = pathname.match(/^\/api\/produtos\/(\d+)$/);
    if (rotaProduto) {
        const id = Number(rotaProduto[1]);
        if (!produtos.inteiro(id, 1)) produtos.falhar('ID inválido.');
        if (metodo === 'GET') { const detalhe = produtos.detalhar(id); return json(res, 200, podeConsultarDados(req, 131, 'consultar_custos') ? detalhe : semCusto(detalhe)); }
        if (metodo === 'PUT') { const dados = await lerJSON(req); if (!podeConsultarDados(req, 131, 'consultar_custos')) delete dados.custo_centavos; const alterado = produtos.editar(id, dados); return json(res, 200, podeConsultarDados(req, 131, 'consultar_custos') ? alterado : semCusto(alterado)); }
        if (metodo === 'DELETE') return json(res, 200, produtos.excluir(id));
        return json(res, 405, { erro: 'Método não permitido.' });
    }
    if (pathname === '/api/categorias' && metodo === 'GET') {
        return json(res, 200, db.prepare('SELECT * FROM categorias ORDER BY nome').all());
    }
    if (pathname === '/api/movimentacoes') {
        if (metodo === 'GET') {
            const resultado = estoque.listarMovimentacoes(searchParams);
            return json(res, 200, searchParams.has('pagina') ? resultado : resultado.itens);
        }
        if (metodo === 'POST') return json(res, 201, estoque.movimentar(await lerJSON(req)));
        return json(res, 405, { erro: 'Método não permitido.' });
    }
    if (pathname === '/api/estoque/ajustes' && metodo === 'POST') return json(res, 201, estoque.ajustar(await lerJSON(req)));
    return json(res, 404, { erro: 'Rota não encontrada.' });
}

// Serve a página web e protege o servidor contra requisições inválidas.
const servidor = http.createServer(async (req, res) => {
    const endereco = req.socket.remoteAddress;
    const proxyLocal = process.env.TRUST_PROXY === 'loopback' && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(endereco);
    req.origem = proxyLocal && isIP(req.headers['x-real-ip'] || '') ? req.headers['x-real-ip'] : endereco;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.once('finish', () => {
        if (!req.url?.startsWith('/api/') || req.url.startsWith('/api/auth/') || req.url.startsWith('/api/admin/') || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
        try {
            const caminho = new URL(req.url, 'http://localhost').pathname;
            const partes = caminho.split('/').filter(Boolean);
            auth.auditar(req.usuario?.id, req.method.toLowerCase(), partes[1] || 'api', partes[2] || null, req, res.statusCode < 400 ? 'sucesso' : 'negado');
        } catch { /* Falhas de auditoria não alteram o resultado comercial já enviado. */ }
    });
    try {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname.startsWith('/api/')) return await atenderAPI(req, res, url);
        const arquivo = Object.hasOwn(arquivos, url.pathname) ? arquivos[url.pathname] : null;
        if (!arquivo || req.method !== 'GET') return json(res, 404, { erro: 'Página não encontrada.' });
        const conteudo = readFileSync(join(__dirname, 'public', arquivo[0]));
        res.writeHead(200, { 'Content-Type': arquivo[1] + '; charset=utf-8' });
        res.end(conteudo);
    } catch (erro) {
        if (!erro.status) console.error(erro);
        if (!res.headersSent) json(res, erro.status || 500, { erro: erro.status ? erro.message : 'Erro interno do servidor.' });
    }
});
servidor.listen(porta, host, () => {
    console.log(`ERP disponível em http://127.0.0.1:${servidor.address().port}`);
});

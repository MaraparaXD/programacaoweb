const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const db = require('./banco');
const produtos = require('./produtos');
const estoque = require('./estoque');
const cadastros = require('./cadastros');
const pedidos = require('./pedidos');
const operacoes = require('./operacoes');
const acesso = require('./acesso');

// Porta local compartilhada pela página e pela API.
const porta = Number(process.env.PORT || 3000);

// Arquivos públicos permitidos, evitando acesso a arquivos privados.
const arquivos = {
    '/': ['index.html', 'text/html'],
    '/style.css': ['style.css', 'text/css'],
    '/app.js': ['app.js', 'application/javascript']
};

// Envia uma resposta JSON com o código HTTP informado.
function json(res, status, dados) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(dados));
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
    await acesso.autorizar(req, pathname);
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
    if (pathname === '/api/dashboard' && metodo === 'GET') return json(res, 200, operacoes.relatorio(searchParams));
    if (pathname === '/api/relatorio' && metodo === 'GET') return json(res, 200, { ...estoque.resumo(), ...operacoes.relatorio(searchParams) });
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
        if (metodo === 'GET') return json(res, 200, pedidos.listar(searchParams));
        if (metodo === 'POST') return json(res, 201, pedidos.criar(await lerJSON(req)));
    }
    if (idTexto && idTexto[1] === 'pedidos') {
        if (!produtos.inteiro(id, 1)) produtos.falhar('ID inválido.');
        if (metodo === 'GET') return json(res, 200, pedidos.obter(id));
        if (metodo === 'PUT') return json(res, 200, pedidos.editar(id, await lerJSON(req)));
    }
    const acaoPedido = pathname.match(/^\/api\/pedidos\/(\d+)\/(confirmar|liberar|cancelar|faturar)$/);
    if (acaoPedido && metodo === 'POST') {
        const pedidoId = Number(acaoPedido[1]);
        const resultado = acaoPedido[2] === 'confirmar' ? pedidos.confirmar(pedidoId)
            : acaoPedido[2] === 'liberar' ? pedidos.liberar(pedidoId)
                : acaoPedido[2] === 'cancelar' ? pedidos.cancelar(pedidoId) : operacoes.faturarPedido(pedidoId);
        return json(res, 200, resultado);
    }
    const statusCliente = pathname.match(/^\/api\/clientes\/(\d+)\/status$/);
    if (statusCliente && metodo === 'PATCH') return json(res, 200, cadastros.alterarStatusCliente(Number(statusCliente[1]), await lerJSON(req)));
    if (pathname === '/api/recebimentos') {
        if (metodo === 'GET') return json(res, 200, operacoes.listarRecebimentos(searchParams));
        if (metodo === 'POST') return json(res, 201, operacoes.criarRecebimento(await lerJSON(req)));
    }
    if (idTexto && idTexto[1] === 'recebimentos' && metodo === 'GET') return json(res, 200, operacoes.obterRecebimento(id));
    const acaoRecebimento = pathname.match(/^\/api\/recebimentos\/(\d+)\/confirmar$/);
    if (acaoRecebimento && metodo === 'POST') return json(res, 200, operacoes.confirmarRecebimento(Number(acaoRecebimento[1])));
    if (pathname === '/api/cargas') {
        if (metodo === 'GET') return json(res, 200, operacoes.listarCargas(searchParams));
        if (metodo === 'POST') return json(res, 201, operacoes.criarCarga(await lerJSON(req)));
    }
    if (idTexto && idTexto[1] === 'cargas' && metodo === 'GET') return json(res, 200, operacoes.obterCarga(id));
    const acaoCarga = pathname.match(/^\/api\/cargas\/(\d+)\/(separar|conferir|cancelar|faturar)$/);
    if (acaoCarga && metodo === 'POST') return json(res, 200, acaoCarga[2] === 'faturar'
        ? operacoes.faturarCarga(Number(acaoCarga[1])) : operacoes.atualizarCarga(Number(acaoCarga[1]), acaoCarga[2]));
    if (pathname === '/api/faturamentos' && metodo === 'GET') return json(res, 200, operacoes.listarFaturamentos(searchParams));
    if (idTexto && idTexto[1] === 'faturamentos' && metodo === 'GET') return json(res, 200, operacoes.obterFaturamento(id));
    if (pathname === '/api/produtos') {
        if (metodo === 'GET') {
            const resultado = produtos.listar(searchParams);
            return json(res, 200, searchParams.has('pagina') ? resultado : resultado.itens);
        }
        if (metodo === 'POST') return json(res, 201, produtos.cadastrar(await lerJSON(req)));
        return json(res, 405, { erro: 'Método não permitido.' });
    }
    const rotaProduto = pathname.match(/^\/api\/produtos\/(\d+)$/);
    if (rotaProduto) {
        const id = Number(rotaProduto[1]);
        if (!produtos.inteiro(id, 1)) produtos.falhar('ID inválido.');
        if (metodo === 'GET') return json(res, 200, produtos.detalhar(id));
        if (metodo === 'PUT') return json(res, 200, produtos.editar(id, await lerJSON(req)));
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
servidor.listen(porta, '127.0.0.1', () => {
    console.log(`ERP disponível em http://127.0.0.1:${servidor.address().port}`);
});

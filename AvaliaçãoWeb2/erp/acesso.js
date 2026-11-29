const { falhar } = require('./util');
const auth = require('./auth');

function contextoDaRota(metodo, caminho) {
    const partes = caminho.split('/').filter(Boolean);
    const modulos = {
        produtos: 'produtos', categorias: 'cadastros', clientes: 'clientes', fornecedores: 'fornecedores',
        'planos-pagamento': 'planos_pagamento', vendedores: 'cadastros', filiais: 'cadastros',
        pedidos: 'pedidos', recebimentos: 'recebimentos', cargas: 'cargas', faturamentos: 'faturamentos',
        movimentacoes: 'estoque', estoque: 'estoque', relatorio: 'relatorios', dashboard: 'relatorios'
    };
    const modulo = partes[1] === 'admin' ? 'administracao' : modulos[partes[1]] || 'api';
    const sufixo = /^\d+$/.test(partes[2] || '') ? partes[3] : partes[2];
    const acao = metodo === 'GET' ? 'consultar'
        : metodo === 'POST' ? (sufixo || 'criar')
            : metodo === 'PUT' ? 'editar'
                : metodo === 'PATCH' ? (sufixo || 'alterar_status')
                    : metodo === 'DELETE' ? 'excluir' : 'desconhecida';
    return { modulo, acao, metodo, caminho };
}

function rotinaDaRota(contexto) {
    const caminho = contexto.caminho;
    const opcoes = caminho.match(/^\/api\/opcoes\/(203|302|316|336|1122|1301|901)$/);
    if (opcoes && contexto.metodo === 'GET') return Number(opcoes[1]);
    const regras = [
        [/^\/api\/admin\/usuarios\/\d+\/permissoes/, 530],
        [/^\/api\/admin\/usuarios\/\d+\/filiais/, 131],
        [/^\/api\/admin\/usuarios/, 528], [/^\/api\/admin\/perfis/, 530],
        [/^\/api\/admin\/permissoes/, 530], [/^\/api\/admin\/catalogo/, 529],
        [/^\/api\/admin\/auditoria/, 528], [/^\/api\/clientes/, 302], [/^\/api\/fornecedores/, 202],
        [/^\/api\/planos-pagamento/, 523], [/^\/api\/produtos|^\/api\/categorias/, 203],
        [/^\/api\/pedidos/, /\/faturar$/.test(caminho) ? 1406 : (/\/(confirmar|liberar|cancelar)$/.test(caminho) ? 336 : (contexto.metodo === 'PUT' ? 336 : 316))],
        [/^\/api\/recebimentos/, 1301], [/^\/api\/cargas/, /\/faturar$/.test(caminho) ? 1402 : 901],
        [/^\/api\/faturamentos/, 1402], [/^\/api\/movimentacoes|^\/api\/estoque/, 1122],
        [/^\/api\/relatorio|^\/api\/dashboard/, 700], [/^\/api\/(vendedores|filiais)/, 302]
    ];
    return regras.find(([padrao]) => padrao.test(caminho))?.[1] || 0;
}

function permissaoDaRota(contexto) {
    if (contexto.modulo === 'administracao') {
        if (contexto.caminho.includes('/permissoes')) return contexto.acao === 'consultar' ? 'consultar' : 'gerenciar';
        if (contexto.caminho.includes('/usuarios') || contexto.caminho.includes('/auditoria')) return contexto.acao === 'consultar' ? 'consultar' : 'gerenciar';
        if (contexto.caminho.includes('/catalogo')) return 'consultar';
        return contexto.acao === 'consultar' ? 'consultar' : 'gerenciar';
    }
    const fim = contexto.caminho.split('/').filter(Boolean).at(-1);
    if (fim === 'status' || /^\/api\/estoque\/ajustes$/.test(contexto.caminho)) return 'editar';
    const acoes = { confirmar: 'confirmar', liberar: 'liberar', cancelar: 'cancelar', faturar: 'faturar', separar: 'separar', conferir: 'conferir' };
    if (acoes[fim]) return acoes[fim];
    if (contexto.modulo === 'estoque' && contexto.metodo === 'POST') return 'editar';
    return contexto.acao;
}

let verificarPermissao = auth.verificarPermissao;

function configurarVerificador(verificador) {
    if (typeof verificador !== 'function') throw new TypeError('O verificador precisa ser uma função.');
    verificarPermissao = verificador;
}

async function autorizar(req, caminho) {
    const contexto = contextoDaRota(req.method, caminho);
    contexto.rotina = rotinaDaRota(contexto);
    contexto.permissao = permissaoDaRota(contexto);
    if (!contexto.rotina) falhar('Rota não encontrada.', 404);
    if (!await verificarPermissao(req, contexto)) falhar('Acesso não autorizado.', 403);
    return contexto;
}

module.exports = { contextoDaRota, configurarVerificador, autorizar, rotinaDaRota, permissaoDaRota };

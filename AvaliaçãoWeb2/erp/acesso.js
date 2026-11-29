const { falhar } = require('./util');

// Resolve o módulo e a ação para um futuro controle central de permissões.
function contextoDaRota(metodo, caminho) {
    const partes = caminho.split('/').filter(Boolean);
    const modulos = {
        produtos: 'produtos', categorias: 'cadastros', clientes: 'clientes', fornecedores: 'fornecedores',
        'planos-pagamento': 'planos_pagamento', vendedores: 'cadastros', filiais: 'cadastros',
        pedidos: 'pedidos', recebimentos: 'recebimentos', cargas: 'cargas', faturamentos: 'faturamentos',
        movimentacoes: 'estoque', estoque: 'estoque', relatorio: 'relatorios', dashboard: 'relatorios'
    };
    const modulo = modulos[partes[1]] || 'api';
    const sufixo = /^\d+$/.test(partes[2] || '') ? partes[3] : partes[2];
    const acao = metodo === 'GET' ? 'consultar'
        : metodo === 'POST' ? (sufixo || 'criar')
            : metodo === 'PUT' ? 'editar'
                : metodo === 'PATCH' ? (sufixo || 'alterar_status')
                    : metodo === 'DELETE' ? 'excluir' : 'desconhecida';
    return { modulo, acao, metodo, caminho };
}

let verificarPermissao = async () => true;

// Permite instalar futuramente um verificador único sem espalhar regras pelas rotas.
function configurarVerificador(verificador) {
    if (typeof verificador !== 'function') throw new TypeError('O verificador precisa ser uma função.');
    verificarPermissao = verificador;
}

async function autorizar(req, caminho) {
    const contexto = contextoDaRota(req.method, caminho);
    if (!await verificarPermissao(req, contexto)) falhar('Acesso não autorizado.', 403);
    return contexto;
}

module.exports = { contextoDaRota, configurarVerificador, autorizar };

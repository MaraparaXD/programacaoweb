import { pode } from './api.js';

export const rotas = [
    { caminho: '/dashboard', titulo: 'Visão geral', grupo: 'Início', icone: 'painel', modulo: 'dashboard' },
    { caminho: '/vendas/316', titulo: 'Digitar pedido', grupo: 'Vendas', codigo: 316, icone: 'pedidos', modulo: 'pedidos' },
    { caminho: '/vendas/336', titulo: 'Consultar pedidos', grupo: 'Vendas', codigo: 336, icone: 'pedidos', modulo: 'pedidos', consulta: 316 },
    { caminho: '/cadastros/302', titulo: 'Clientes', grupo: 'Cadastros', codigo: 302, icone: 'cadastros', modulo: 'cadastros' },
    { caminho: '/cadastros/202', titulo: 'Fornecedores', grupo: 'Cadastros', codigo: 202, icone: 'cadastros', modulo: 'cadastros' },
    { caminho: '/cadastros/203', titulo: 'Produtos', grupo: 'Cadastros', codigo: 203, icone: 'estoque', modulo: 'cadastros' },
    { caminho: '/cadastros/523', titulo: 'Planos de pagamento', grupo: 'Cadastros', codigo: 523, icone: 'cadastros', modulo: 'cadastros' },
    { caminho: '/estoque/1122', titulo: 'Estoque e movimentações', grupo: 'Estoque', codigo: 1122, icone: 'estoque', modulo: 'estoque' },
    { caminho: '/estoque/1301', titulo: 'Receber mercadoria', grupo: 'Estoque', codigo: 1301, icone: 'estoque', modulo: 'estoque' },
    { caminho: '/expedicao/901', titulo: 'Montagem de carga', grupo: 'Expedição', codigo: 901, icone: 'expedicao', modulo: 'expedicao' },
    { caminho: '/faturamento/1402', titulo: 'Faturamento de carga', grupo: 'Faturamento', codigo: 1402, icone: 'faturamento', modulo: 'faturamento' },
    { caminho: '/faturamento/1406', titulo: 'Faturar pedido', grupo: 'Faturamento', codigo: 1406, icone: 'faturamento', modulo: 'faturamento' },
    { caminho: '/relatorios', titulo: 'Relatórios comerciais', grupo: 'Relatórios', codigo: 700, icone: 'relatorios', modulo: 'relatorios' },
    { caminho: '/seguranca/528', titulo: 'Usuários', grupo: 'Segurança', codigo: 528, icone: 'usuario', modulo: 'iam' },
    { caminho: '/seguranca/perfis', titulo: 'Perfis de acesso', grupo: 'Segurança', codigo: 530, icone: 'seguranca', modulo: 'iam' },
    { caminho: '/seguranca/530', titulo: 'Permissões', grupo: 'Segurança', codigo: 530, icone: 'seguranca', modulo: 'iam' },
    { caminho: '/seguranca/131', titulo: 'Acesso a dados', grupo: 'Segurança', codigo: 131, icone: 'seguranca', modulo: 'iam' },
    { caminho: '/seguranca/529', titulo: 'Catálogo de rotinas', grupo: 'Segurança', codigo: 529, icone: 'cadastros', modulo: 'iam' },
    { caminho: '/seguranca/auditoria', titulo: 'Auditoria', grupo: 'Segurança', codigo: 528, icone: 'seguranca', modulo: 'iam' }
];
export function permitida(rota) { return !rota.codigo || (pode(rota.codigo) && (!rota.consulta || pode(rota.consulta))); }
export function navegar(caminho) { location.hash = '#' + (caminho.startsWith('/') ? caminho : '/' + caminho); }
export function lerRota() {
    const antigas = { painel: '/dashboard', clientes: '/cadastros/302', fornecedores: '/cadastros/202', planos: '/cadastros/523', produtos: '/cadastros/203', pedidos: '/vendas/336', recebimentos: '/estoque/1301', cargas: '/expedicao/901', faturamentos: '/faturamento/1402', movimentacoes: '/estoque/1122', administracao: '/seguranca/528', relatorios: '/relatorios' };
    const [trecho, busca = ''] = location.hash.slice(1).split('?');
    const caminho = antigas[trecho] || trecho || '/dashboard';
    return { rota: rotas.find(r => r.caminho === caminho), parametros: new URLSearchParams(busca) };
}
export const carregarModulo = {
    dashboard: () => import('./modulos/dashboard.js'), cadastros: () => import('./modulos/cadastros.js'),
    pedidos: () => import('./modulos/pedidos.js'), estoque: () => import('./modulos/estoque.js'),
    expedicao: () => import('./modulos/expedicao.js'), faturamento: () => import('./modulos/faturamento.js'),
    relatorios: () => import('./modulos/relatorios.js'), iam: () => import('./modulos/iam.js')
};

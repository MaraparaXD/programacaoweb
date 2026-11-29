import { api, pode } from '../api.js';
import { cabecalho, carregando, erroTela, moeda, escapar, status } from '../componentes.js';

function atalho(caminho, titulo, descricao, codigo) {
    return `<a class="shortcut" href="#${caminho}"><span class="routine-tag">${codigo}</span><strong>${escapar(titulo)}</strong><small>${escapar(descricao)}</small></a>`;
}

export async function renderizar(raiz, contexto) {
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Visão geral', descricao: 'Acompanhe a operação comercial e acesse as rotinas mais usadas.' });
    const atalhos = document.createElement('section');
    atalhos.className = 'shortcut-grid';
    atalhos.setAttribute('aria-label', 'Acesso rápido');
    atalhos.innerHTML = [
        pode(316) ? atalho('/vendas/316', 'Digitar pedido', 'Inclua produtos e confirme a reserva.', 316) : '',
        pode(316) && pode(336) ? atalho('/vendas/336', 'Consultar pedidos', 'Edite e acompanhe o fluxo comercial.', 336) : '',
        pode(901) ? atalho('/expedicao/901', 'Montagem de carga', 'Organize pedidos liberados para expedição.', 901) : '',
        pode(1122) ? atalho('/estoque/1122', 'Estoque', 'Consulte disponibilidade e movimentações.', 1122) : ''
    ].join('');
    raiz.append(atalhos);
    if (!pode(700)) return;
    const area = document.createElement('div'); raiz.append(area); carregando(area);
    try {
        const dados = await api('/dashboard');
        if (!area.isConnected) return;
        area.innerHTML = `<section class="metric-grid" aria-label="Indicadores comerciais">
            <article class="metric"><span>Pedidos pendentes</span><strong>${Number(dados.pedidos_pendentes || 0)}</strong>${pode(316) && pode(336) ? '<a href="#/vendas/336?status=pendente">Ver fila</a>' : ''}</article>
            <article class="metric"><span>Pedidos liberados</span><strong>${Number(dados.pedidos_liberados || 0)}</strong>${pode(316) && pode(336) ? '<a href="#/vendas/336?status=liberado">Acompanhar</a>' : ''}</article>
            <article class="metric"><span>Estoque baixo</span><strong>${Number(dados.estoque_baixo || 0)}</strong>${pode(203) ? '<a href="#/cadastros/203?estoque_baixo=1">Ver produtos</a>' : ''}</article>
            <article class="metric"><span>Faturamento no período</span><strong>${moeda(dados.faturamento_centavos)}</strong><a href="#/relatorios">Abrir relatório</a></article>
        </section>
        <div class="dashboard-grid"><section class="panel"><div class="panel-header"><h2>Operação comercial</h2></div>
            <dl class="detail-grid"><dt>Produtos cadastrados</dt><dd>${Number(dados.produtos || 0)}</dd><dt>Clientes ativos</dt><dd>${Number(dados.clientes || 0)}</dd><dt>Fornecedores ativos</dt><dd>${Number(dados.fornecedores || 0)}</dd><dt>Pedidos faturados</dt><dd>${Number(dados.pedidos_faturados || 0)}</dd><dt>Valor em estoque</dt><dd>${moeda(dados.estoque_valor_centavos)}</dd></dl>
        </section><section class="panel"><div class="panel-header"><h2>Mais vendidos</h2></div><div class="table-region"><table class="data-table"><thead><tr><th scope="col">Produto</th><th scope="col" class="numeric">Quantidade</th></tr></thead><tbody>${(dados.mais_vendidos || []).map(item => `<tr><td>${escapar(item.produto || item.nome)}</td><td class="numeric">${Number(item.quantidade || item.total || 0)}</td></tr>`).join('') || '<tr><td colspan="2">Ainda não há vendas no período.</td></tr>'}</tbody></table></div></section></div>`;
    } catch (erro) { erroTela(area, erro, () => renderizar(raiz, contexto)); }
}

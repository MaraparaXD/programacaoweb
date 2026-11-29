import { api, pode } from '../api.js';
import { cabecalho, campo, carregando, erroTela, moeda, escapar } from '../componentes.js';

const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const inicioMes = () => hoje().slice(0, 8) + '01';

export async function renderizar(raiz, contexto) {
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Relatórios comerciais', codigo: 700, descricao: 'Filtros e agregações são processados no servidor conforme seu acesso.' });
    const parametros = contexto.parametros || new URLSearchParams();
    const form = document.createElement('form'); form.className = 'toolbar filters'; form.setAttribute('role', 'search');
    form.innerHTML = `${campo({ nome: 'inicio', rotulo: 'Data inicial', tipo: 'date', valor: parametros.get('inicio') || inicioMes() })}${campo({ nome: 'fim', rotulo: 'Data final', tipo: 'date', valor: parametros.get('fim') || hoje() })}<button class="button button-primary" type="submit">Atualizar relatório</button>`;
    const area = document.createElement('div'); raiz.append(form, area);
    async function carregar() {
        carregando(area);
        const consulta = new URLSearchParams(new FormData(form));
        history.replaceState(null, '', '#/relatorios?' + consulta.toString());
        try {
            const d = await api('/relatorio?' + consulta);
            area.innerHTML = `<section class="metric-grid" aria-label="Resumo do período">
                <article class="metric"><span>Pedidos pendentes</span><strong>${Number(d.pedidos_pendentes || 0)}</strong></article>
                <article class="metric"><span>Pedidos liberados</span><strong>${Number(d.pedidos_liberados || 0)}</strong></article>
                <article class="metric"><span>Pedidos faturados</span><strong>${Number(d.pedidos_faturados || 0)}</strong></article>
                <article class="metric"><span>Faturamento</span><strong>${moeda(d.faturamento_centavos)}</strong></article>
            </section><div class="dashboard-grid"><section class="panel"><h2>Vendas por categoria</h2><div class="table-region"><table class="data-table"><thead><tr><th scope="col">Categoria</th><th scope="col" class="numeric">Quantidade</th><th scope="col" class="numeric">Valor</th></tr></thead><tbody>${(d.vendas_categoria || []).map(i => `<tr><td>${escapar(i.categoria || 'Sem categoria')}</td><td class="numeric">${Number(i.quantidade || 0)}</td><td class="numeric">${moeda(i.total_centavos ?? i.valor_centavos)}</td></tr>`).join('') || '<tr><td colspan="3">Sem vendas no período.</td></tr>'}</tbody></table></div></section>
            <section class="panel"><h2>Posição de estoque</h2><dl class="detail-grid"><dt>Itens cadastrados</dt><dd>${Number(d.produtos || d.total_produtos || 0)}</dd><dt>Itens com estoque baixo</dt><dd>${Number(d.estoque_baixo || 0)}</dd><dt>Quantidade física</dt><dd>${Number(d.quantidade_estoque || d.estoque_total || 0)}</dd><dt>Valor em estoque</dt><dd>${moeda(d.estoque_valor_centavos)}</dd></dl></section></div>`;
        } catch (erro) { erroTela(area, erro, carregar); }
    }
    form.addEventListener('submit', e => { e.preventDefault(); carregar(); });
    await carregar();
}

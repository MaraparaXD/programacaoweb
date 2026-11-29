import { api, sessao } from './api.js';
import { obterSessao, irParaLogin, alterarSenha } from './autenticacao.js';
import { rotas, permitida, navegar, lerRota, carregarModulo } from './rotas.js';
import { escapar, icone, carregando, erroTela, confirmar, notificar } from './componentes.js';

let revisao = 0;
let enderecoAnterior = '';
const conteudo = document.querySelector('#conteudo-principal');
const menu = document.querySelector('#menu-toggle');
const sidebar = document.querySelector('#sidebar');
const overlay = document.querySelector('#menu-overlay');
const pesquisa = document.querySelector('#pesquisa-rotina');
const resultados = document.querySelector('#resultados-rotina');
const consultaMovel = matchMedia('(max-width: 768px)');

function menuMovel(aberto) {
    document.body.classList.toggle('menu-aberto', aberto); overlay.hidden = !aberto;
    document.querySelector('.workspace').inert = aberto;
    sidebar.inert = !aberto;
    menu.setAttribute('aria-expanded', String(aberto));
    if (aberto) sidebar.querySelector('a')?.focus(); else menu.focus();
}

function sincronizarMenu() {
    const movel = consultaMovel.matches;
    document.body.classList.remove('menu-aberto'); overlay.hidden = true;
    document.querySelector('.workspace').inert = false;
    sidebar.inert = movel;
    menu.setAttribute('aria-expanded', String(!movel));
}

function montarNavegacao() {
    const grupos = new Map();
    for (const rota of rotas.filter(permitida)) {
        if (!grupos.has(rota.grupo)) grupos.set(rota.grupo, []);
        grupos.get(rota.grupo).push(rota);
    }
    document.querySelector('#navegacao').innerHTML = [...grupos].map(([grupo, lista]) => grupo === 'Início'
        ? lista.map(linkRotina).join('')
        : `<details class="nav-group" open><summary class="nav-label">${icone(lista[0].icone)}<span class="nav-text">${escapar(grupo)}</span>${icone('proximo')}</summary><div>${lista.map(linkRotina).join('')}</div></details>`).join('');
}
function linkRotina(rota) { return `<a class="nav-link" href="/#${rota.caminho}" title="${escapar((rota.codigo || '') + ' ' + rota.titulo)}">${rota.codigo ? `<span class="nav-code">${rota.codigo}</span>` : icone(rota.icone)}<span class="nav-text">${escapar(rota.titulo)}</span></a>`; }

async function abrirRota() {
    if (window.erpAlterado && enderecoAnterior && location.hash !== enderecoAnterior) {
        if (!await confirmar('Sair sem salvar?', 'As alterações deste pedido ainda não foram salvas.', 'Descartar alterações', true)) {
            history.replaceState(null, '', enderecoAnterior); return;
        }
        window.erpAlterado = false;
    }
    const numero = ++revisao;
    const { rota, parametros } = lerRota();
    enderecoAnterior = location.hash;
    if (document.body.classList.contains('menu-aberto')) menuMovel(false);
    resultados.hidden = true; pesquisa.setAttribute('aria-expanded', 'false');
    document.querySelectorAll('dialog').forEach(d => d.close());
    document.querySelectorAll('.nav-link').forEach(link => {
        const atual = rota && new URL(link.href).hash === '#' + rota.caminho;
        link.classList.toggle('active', Boolean(atual));
        if (atual) { link.setAttribute('aria-current', 'page'); const grupo = link.closest('details'); if (grupo) grupo.open = true; }
        else link.removeAttribute('aria-current');
    });
    conteudo.replaceChildren(); const tela = document.createElement('div'); tela.className = 'routine-view'; conteudo.append(tela);
    if (!rota || !permitida(rota)) {
        tela.innerHTML = `<div class="empty-state access-denied">${icone('seguranca')}<h1>${rota ? 'Acesso não permitido' : 'Rotina não encontrada'}</h1><p>${rota ? 'Seu perfil não possui acesso a esta rotina. Consulte o administrador.' : 'Confira o endereço ou escolha uma rotina no menu.'}</p><a href="/#/dashboard" class="button button-secondary">Voltar à visão geral</a></div>`;
        conteudo.setAttribute('aria-busy', 'false'); return;
    }
    document.title = `${rota.titulo} | Mini ERP`;
    document.querySelector('#breadcrumbs').innerHTML = `<a href="/#/dashboard">Mini ERP</a><span aria-hidden="true">/</span><span>${escapar(rota.grupo)}</span>${rota.grupo !== 'Início' ? `<span aria-hidden="true">/</span><strong>${escapar(rota.titulo)}</strong>` : ''}`;
    carregando(tela); conteudo.setAttribute('aria-busy', 'true');
    try {
        const modulo = await carregarModulo[rota.modulo]();
        if (numero !== revisao) return;
        tela.replaceChildren();
        await modulo.renderizar(tela, { rota: rota.caminho, codigo: rota.codigo, parametros, navegar, atualizar: abrirRota });
        if (numero === revisao) { conteudo.setAttribute('aria-busy', 'false'); tela.querySelector('h1')?.focus({ preventScroll: true }); window.scrollTo(0, 0); }
    } catch (erro) { if (numero === revisao) { conteudo.setAttribute('aria-busy', 'false'); erroTela(tela, erro, abrirRota); } }
}

function iniciarPesquisa() {
    const ocultar = () => { resultados.hidden = true; pesquisa.setAttribute('aria-expanded', 'false'); };
    pesquisa.addEventListener('input', () => {
        const termo = pesquisa.value.trim().toLocaleLowerCase('pt-BR');
        if (!termo) return ocultar();
        const lista = rotas.filter(r => permitida(r) && `${r.codigo || ''} ${r.titulo} ${r.grupo}`.toLocaleLowerCase('pt-BR').includes(termo)).slice(0, 10);
        resultados.innerHTML = lista.length ? lista.map(r => `<a href="/#${r.caminho}"><span class="nav-code">${r.codigo || ''}</span><span>${escapar(r.titulo)}<small>${escapar(r.grupo)}</small></span></a>`).join('') : '<p>Nenhuma rotina autorizada encontrada.</p>';
        resultados.hidden = false; pesquisa.setAttribute('aria-expanded', 'true');
    });
    pesquisa.addEventListener('keydown', evento => {
        if (['ArrowDown', 'Enter'].includes(evento.key) && !resultados.hidden) { evento.preventDefault(); if (evento.key === 'Enter') resultados.querySelector('a')?.click(); else resultados.querySelector('a')?.focus(); }
        if (evento.key === 'Escape') ocultar();
    });
    resultados.addEventListener('keydown', evento => {
        const links = [...resultados.querySelectorAll('a')]; const i = links.indexOf(document.activeElement);
        if (['ArrowDown', 'ArrowUp'].includes(evento.key)) { evento.preventDefault(); links[(i + (evento.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]?.focus(); }
        if (evento.key === 'Escape') { ocultar(); pesquisa.focus(); }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.routine-search')) ocultar(); });
}

async function iniciar() {
    try {
        const usuario = await obterSessao(); if (!usuario) return irParaLogin();
        document.querySelector('#identidade-usuario').textContent = usuario.nome;
        document.querySelector('#perfil-usuario').textContent = usuario.perfil;
        document.querySelector('#avatar-usuario').textContent = usuario.nome.trim().split(/\s+/).slice(0, 2).map(t => t[0]).join('').toUpperCase();
        montarNavegacao(); menu.innerHTML = icone('menu'); iniciarPesquisa();
        if (usuario.troca_senha) await alterarSenha(true);
        await abrirRota();
    } catch (erro) { erroTela(conteudo, erro, iniciar); }
}

document.querySelector('.skip-link').addEventListener('click', evento => {
    evento.preventDefault(); conteudo.focus(); conteudo.scrollIntoView({ block: 'start' });
});
menu.addEventListener('click', () => {
    if (consultaMovel.matches) menuMovel(!document.body.classList.contains('menu-aberto'));
    else { const compacta = document.body.classList.toggle('sidebar-compacta'); menu.setAttribute('aria-expanded', String(!compacta)); menu.setAttribute('aria-label', compacta ? 'Expandir navegação' : 'Recolher navegação'); }
});
overlay.addEventListener('click', () => menuMovel(false));
document.addEventListener('keydown', evento => {
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') { evento.preventDefault(); pesquisa.focus(); }
    if (evento.key === 'Escape' && document.body.classList.contains('menu-aberto')) menuMovel(false);
    if (evento.key === 'Tab' && document.body.classList.contains('menu-aberto')) {
        const links = [...sidebar.querySelectorAll('a,summary')].filter(e => e.getClientRects().length); const primeiro = links[0], ultimo = links.at(-1);
        if (evento.shiftKey && document.activeElement === primeiro) { evento.preventDefault(); ultimo.focus(); }
        else if (!evento.shiftKey && document.activeElement === ultimo) { evento.preventDefault(); primeiro.focus(); }
    }
});
consultaMovel.addEventListener('change', sincronizarMenu);
document.querySelector('#sair').addEventListener('click', async () => { try { await api('/auth/logout', 'POST', {}); sessao.usuario = null; irParaLogin(); } catch (e) { notificar(e.message, 'erro'); } });
document.querySelector('#alterar-minha-senha').addEventListener('click', () => { document.querySelector('#menu-conta').open = false; alterarSenha().catch(e => notificar(e.message, 'erro')); });
window.addEventListener('hashchange', abrirRota);
window.addEventListener('sessaoexpirada', irParaLogin);
window.addEventListener('beforeunload', evento => { if (window.erpAlterado) { evento.preventDefault(); evento.returnValue = ''; } });
sincronizarMenu();
iniciar();

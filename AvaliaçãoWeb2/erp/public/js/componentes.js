import { api } from './api.js';

export const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, caractere => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[caractere]);
export const moeda = centavos => centavos == null ? 'Restrito' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100);
export function data(valor) {
    if (!valor) return '—';
    const instante = new Date(String(valor).length === 10 ? valor + 'T12:00:00' : String(valor).replace(' ', 'T'));
    return Number.isNaN(instante.getTime()) ? String(valor) : new Intl.DateTimeFormat('pt-BR', String(valor).length === 10 ? {} : { dateStyle: 'short', timeStyle: 'short' }).format(instante);
}

const desenhos = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', fechar: '<path d="m6 6 12 12M18 6 6 18"/>',
    busca: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>', mais: '<path d="M12 5v14M5 12h14"/>',
    olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    'olho-fechado': '<path d="m3 3 18 18M9 5.4c1-.3 2-.4 3-.4 6 0 10 7 10 7a20 20 0 0 1-3 3.5M6 6.5A23 23 0 0 0 2 12s4 7 10 7c2 0 4-.8 5.4-1.7"/>',
    painel: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    cadastros: '<path d="M4 5h6l2 2h8v13H4Z"/><path d="M8 12h8M8 16h5"/>',
    pedidos: '<path d="M7 3h10v4H7zM7 5H4v16h16V5h-3M8 12h8M8 16h5"/>',
    estoque: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 8v10l9 5 9-5V8M12 13v10M7 5.8l9 5"/>',
    expedicao: '<path d="M2 5h12v13H2zM14 10h4l4 4v4h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    faturamento: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h3"/>',
    relatorios: '<path d="M4 3v18h17M8 16v-5M13 16V7M18 16v-8"/>',
    seguranca: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>',
    editar: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14z"/>', excluir: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
    voltar: '<path d="m14 5-7 7 7 7"/>', proximo: '<path d="m10 5 7 7-7 7"/>', verificar: '<path d="m5 12 4 4L19 6"/>',
    sair: '<path d="M9 4H4v16h5M10 12h11m-4-4 4 4-4 4"/>', usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    vazio: '<path d="M4 8h16v13H4zM8 3h8l4 5H4l4-5ZM9 13h6"/>', atualizar: '<path d="M20 7V3l-4 4a8 8 0 1 0 3 10M16 7h4"/>'
};
const aliasIcones = { eye: 'olho', edit: 'editar', trash: 'excluir', logout: 'sair', users: 'usuario', shield: 'seguranca', building: 'cadastros', power: 'verificar', key: 'seguranca', copy: 'cadastros' };
export function icone(nome) { return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${desenhos[aliasIcones[nome] || nome] || desenhos.cadastros}</svg>`; }
const nomesStatus = { rascunho: 'Rascunho', pendente: 'Pendente', liberado: 'Liberado', em_separacao: 'Em separação', faturado: 'Faturado', cancelado: 'Cancelado', aberta: 'Aberta', conferida: 'Conferida', faturada: 'Faturada', cancelada: 'Cancelada', confirmado: 'Confirmado', ativo: 'Ativo', inativo: 'Inativo', sucesso: 'Sucesso', negado: 'Negado' };
export function status(valor) {
    const texto = typeof valor === 'boolean' || typeof valor === 'number' ? (valor ? 'ativo' : 'inativo') : String(valor || '');
    const classe = ['ativo', 'sucesso', 'liberado', 'confirmado', 'faturado', 'faturada'].includes(texto) ? 'success' : ['cancelado', 'cancelada', 'inativo', 'negado'].includes(texto) ? 'danger' : ['pendente', 'em_separacao', 'conferida'].includes(texto) ? 'warning' : 'neutral';
    return `<span class="badge badge-${classe}">${escapar(nomesStatus[texto] || texto || '—')}</span>`;
}

let tempoAviso;
export function notificar(texto, tipo = 'sucesso') {
    let aviso = document.querySelector('#mensagem');
    if (!aviso) { aviso = document.createElement('div'); aviso.id = 'mensagem'; aviso.setAttribute('role', 'status'); aviso.setAttribute('aria-live', 'polite'); document.body.append(aviso); }
    clearTimeout(tempoAviso); aviso.className = 'toast ' + (tipo === 'erro' ? 'notice-error' : 'notice-success'); aviso.textContent = texto; aviso.hidden = !texto;
    tempoAviso = setTimeout(() => { aviso.hidden = true; }, tipo === 'erro' ? 12000 : 6500);
}

export function cabecalho(raiz, { titulo, descricao = '', codigo, acao, aoAcionar }) {
    const header = document.createElement('div'); header.className = 'page-heading';
    header.innerHTML = `<div><h1 class="page-title" tabindex="-1">${escapar(titulo)}${codigo ? ` <span class="routine-tag">${escapar(codigo)}</span>` : ''}</h1><p class="page-description">${escapar(descricao)}</p></div>`;
    if (acao) { const b = document.createElement('button'); b.type = 'button'; b.className = 'button button-primary'; b.innerHTML = icone('mais') + escapar(acao); b.addEventListener('click', () => Promise.resolve(aoAcionar()).catch(e => notificar(e.message, 'erro'))); header.append(b); }
    raiz.append(header); return header;
}
export function carregando(raiz) { raiz.innerHTML = '<div class="loading-state" role="status"><span class="loading-line"></span>Carregando dados…</div>'; }
export function erroTela(raiz, erro, tentarNovamente) {
    raiz.innerHTML = `<div class="empty-state notice-error" role="alert">${icone('vazio')}<h2>Não foi possível carregar</h2><p>${escapar(erro.message)}</p><button class="button button-secondary" type="button">Tentar novamente</button></div>`;
    raiz.querySelector('button').addEventListener('click', tentarNovamente);
}

export function tabela(raiz, { colunas, registros = [], acoes = [], vazio = 'Nenhum registro encontrado. Ajuste os filtros ou cadastre um novo registro.' }) {
    raiz.replaceChildren();
    const regiao = document.createElement('div'); regiao.className = 'table-region'; regiao.tabIndex = 0; regiao.setAttribute('role', 'region'); regiao.setAttribute('aria-label', 'Tabela de registros, role para consultar as colunas');
    const table = document.createElement('table'); table.className = 'data-table';
    const temAcoes = typeof acoes === 'function' || acoes.length > 0;
    table.innerHTML = `<caption class="sr-only">Registros da rotina selecionada</caption><thead><tr>${colunas.map(c => `<th scope="col"${c.numerico ? ' class="numeric"' : ''}>${escapar(c.titulo)}</th>`).join('')}${temAcoes ? '<th scope="col">Ações</th>' : ''}</tr></thead><tbody></tbody>`;
    const body = table.tBodies[0];
    if (!registros.length) body.innerHTML = `<tr><td colspan="${colunas.length + Number(temAcoes)}"><div class="empty-state">${icone('vazio')}<p>${escapar(vazio)}</p></div></td></tr>`;
    for (const registro of registros) {
        const tr = body.insertRow();
        for (const coluna of colunas) {
            const td = tr.insertCell(); if (coluna.numerico) td.className = 'numeric';
            if (coluna.render) td.innerHTML = coluna.render(registro);
            else td.textContent = registro[coluna.chave] ?? '—';
        }
        if (temAcoes) {
            const celula = tr.insertCell(); const grupo = document.createElement('div'); grupo.className = 'table-actions';
            const lista = typeof acoes === 'function' ? acoes(registro) : acoes;
            for (const acao of lista) {
                if (acao.permitida && !acao.permitida(registro)) continue;
                const b = document.createElement('button'); b.type = 'button'; b.className = 'button button-small ' + (acao.classe || 'button-secondary');
                b.innerHTML = (acao.icone ? icone(acao.icone) : '') + escapar(acao.rotulo);
                b.setAttribute('aria-label', `${acao.rotulo}: ${registro.nome || registro.usuario || registro.razao_social || registro.comprovante || registro.id || ''}`);
                b.disabled = Boolean(typeof acao.disabled === 'function' ? acao.disabled(registro) : acao.disabled);
                b.addEventListener('click', async () => { b.disabled = true; try { await acao.executar(registro); } catch (e) { notificar(e.message, 'erro'); } finally { b.disabled = false; } });
                grupo.append(b);
            }
            celula.append(grupo);
        }
    }
    regiao.append(table); raiz.append(regiao); return table;
}

let sequenciaCampo = 0;
export function campo(config) {
    const { nome, rotulo, tipo = 'text', opcoes = [], valor = '', ajuda } = config;
    const id = `campo-${++sequenciaCampo}`;
    const attrs = Object.entries({ required: config.obrigatorio, disabled: config.disabled, min: config.min, max: config.max, step: config.step, maxlength: config.maxlength, minlength: config.minlength, placeholder: config.placeholder, inputmode: config.inputmode }).filter(([, v]) => v !== undefined && v !== false).map(([k, v]) => `${k}="${escapar(v === true ? k : v)}"`).join(' ');
    const ajudaHtml = ajuda ? `<small class="field-help" id="${id}-ajuda">${escapar(ajuda)}</small>` : '';
    if (tipo === 'grupo-checks') return `<fieldset class="field field-wide checkbox-group"${config.disabled ? ' disabled' : ''}><legend>${escapar(rotulo)}</legend>${opcoes.map(o => `<label><input type="checkbox" name="${escapar(nome)}" value="${escapar(o.valor)}"${(Array.isArray(valor) ? valor.map(String) : []).includes(String(o.valor)) ? ' checked' : ''}${config.disabled ? ' disabled' : ''}>${escapar(o.rotulo)}</label>`).join('') || '<p class="field-help">Nenhuma opção disponível.</p>'}${ajudaHtml}</fieldset>`;
    if (tipo === 'checkbox') return `<label class="field checkbox-field"><input type="checkbox" name="${escapar(nome)}"${valor === true || valor === 1 ? ' checked' : ''} ${attrs}>${escapar(rotulo)}${ajudaHtml}</label>`;
    let controle;
    if (tipo === 'select') controle = `<select id="${id}" name="${escapar(nome)}" ${attrs}><option value="">Selecione…</option>${opcoes.map(o => `<option value="${escapar(o.valor)}"${String(o.valor) === String(valor) ? ' selected' : ''}>${escapar(o.rotulo)}</option>`).join('')}</select>`;
    else if (tipo === 'textarea') controle = `<textarea id="${id}" name="${escapar(nome)}" rows="3" ${attrs}>${escapar(valor)}</textarea>`;
    else controle = `<input id="${id}" name="${escapar(nome)}" type="${escapar(tipo)}" value="${escapar(valor)}" autocomplete="${escapar(config.autocomplete || 'off')}" ${['email', 'password'].includes(tipo) || /usuario|codigo/.test(nome) ? 'spellcheck="false"' : ''} ${attrs}>`;
    return `<label class="field${config.largura === 'full' ? ' field-wide' : ''}" for="${id}">${escapar(rotulo)}${controle}${ajudaHtml}</label>`;
}

export function abrirDialogo({ titulo, descricao = '', largo = false, obrigatorio = false }) {
    const dialog = document.createElement('dialog'); dialog.className = 'dialog' + (largo ? ' dialog-wide' : '');
    const tituloId = `dialogo-${++sequenciaCampo}`; dialog.setAttribute('aria-labelledby', tituloId);
    dialog.innerHTML = `<div class="dialog-header"><div><h2 id="${tituloId}">${escapar(titulo)}</h2>${descricao ? `<p>${escapar(descricao)}</p>` : ''}</div>${!obrigatorio ? `<button type="button" class="icon-button fechar-dialogo" aria-label="Fechar">${icone('fechar')}</button>` : ''}</div><div class="dialog-body"></div>`;
    document.body.append(dialog);
    dialog.querySelector('.fechar-dialogo')?.addEventListener('click', () => dialog.close());
    if (obrigatorio) dialog.addEventListener('cancel', e => e.preventDefault());
    dialog.addEventListener('close', () => dialog.remove());
    dialog.showModal();
    return dialog;
}

// Mantém valores e erros no formulário até o servidor confirmar o sucesso.
export function formularioDialogo({ titulo, descricao, campos = [], valores = {}, salvar, rotuloSalvar = 'Salvar', largo = false, obrigatorio = false }) {
    const dialog = abrirDialogo({ titulo, descricao, largo, obrigatorio }); const body = dialog.querySelector('.dialog-body');
    const form = document.createElement('form');
    form.innerHTML = `<div class="form-grid">${campos.map(c => campo({ ...c, valor: valores[c.nome] ?? c.valor ?? '' })).join('')}</div><p class="dialog-error notice notice-error" role="alert" hidden tabindex="-1"></p><div class="dialog-footer">${!obrigatorio ? '<button type="button" class="button button-secondary cancelar-formulario">Cancelar</button>' : ''}<button class="button button-primary" type="submit">${escapar(rotuloSalvar)}</button></div>`;
    body.append(form); form.querySelector('.cancelar-formulario')?.addEventListener('click', () => dialog.close());
    let alterado = false; form.addEventListener('input', () => { alterado = true; });
    if (!obrigatorio) dialog.addEventListener('cancel', evento => { if (alterado) { evento.preventDefault(); confirmar('Descartar alterações?', 'Os dados ainda não foram salvos.', 'Descartar', true).then(sim => { if (sim) dialog.close(); }); } });
    form.querySelector('input:not([type=checkbox]),select,textarea')?.focus();
    return new Promise(resolve => {
        let resultado = null; dialog.addEventListener('close', () => resolve(resultado));
        form.addEventListener('submit', async evento => {
            evento.preventDefault(); const b = form.querySelector('[type=submit]'); const aviso = form.querySelector('.dialog-error');
            b.disabled = true; b.textContent = 'Salvando…'; aviso.hidden = true; form.setAttribute('aria-busy', 'true');
            const dados = Object.fromEntries(new FormData(form));
            for (const c of campos) {
                if (c.tipo === 'checkbox') dados[c.nome] = form.elements.namedItem(c.nome)?.checked || false;
                if (c.tipo === 'grupo-checks') dados[c.nome] = new FormData(form).getAll(c.nome);
            }
            try { resultado = await salvar(dados, form); alterado = false; dialog.close(); }
            catch (e) { aviso.textContent = e.message; aviso.hidden = false; aviso.focus(); }
            finally { b.disabled = false; b.textContent = rotuloSalvar; form.removeAttribute('aria-busy'); }
        });
    });
}

export function confirmar(titulo, descricao, rotulo = 'Confirmar', perigo = false) {
    const dialog = abrirDialogo({ titulo, descricao });
    dialog.querySelector('.dialog-body').innerHTML = `<div class="dialog-footer"><button class="button button-secondary cancelar" type="button">Voltar</button><button class="button ${perigo ? 'button-danger' : 'button-primary'} confirmar" type="button">${escapar(rotulo)}</button></div>`;
    return new Promise(resolve => { let aceito = false; dialog.addEventListener('close', () => resolve(aceito)); dialog.querySelector('.cancelar').addEventListener('click', () => dialog.close()); dialog.querySelector('.confirmar').addEventListener('click', () => { aceito = true; dialog.close(); }); dialog.querySelector('.cancelar').focus(); });
}

const rotulos = { id: 'Código', nome: 'Nome', usuario: 'Usuário', razao_social: 'Razão social', nome_fantasia: 'Nome fantasia', documento: 'Documento', cnpj: 'CNPJ', email: 'E-mail', telefone: 'Telefone', endereco: 'Endereço', numero: 'Número', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF', cep: 'CEP', ativo: 'Situação', status: 'Situação', cliente_id: 'Código do cliente', cliente: 'Cliente', fornecedor_id: 'Código do fornecedor', fornecedor: 'Fornecedor', categoria_id: 'Código da categoria', categoria: 'Categoria', unidade: 'Unidade', estoque: 'Estoque físico', estoque_minimo: 'Estoque mínimo', estoque_reservado: 'Reservado', estoque_disponivel: 'Disponível', preco_centavos: 'Preço de venda', custo_centavos: 'Preço de custo', limite_credito_centavos: 'Limite de crédito', credito_utilizado_centavos: 'Crédito utilizado', total_centavos: 'Total', subtotal_centavos: 'Subtotal', desconto_centavos: 'Desconto', valor_centavos: 'Valor', quantidade: 'Quantidade', custo_unitario_centavos: 'Custo unitário', preco_unitario_centavos: 'Preço unitário', desconto_percentual: 'Desconto (%)', descricao: 'Descrição', produto: 'Produto', produto_id: 'Código do produto', codigo_barras: 'Código de barras', plano_pagamento: 'Plano de pagamento', plano_pagamento_id: 'Código do plano', parcelas: 'Parcelas', prazo_dias: 'Prazo (dias)', vendedor: 'Vendedor', vendedor_id: 'Código do vendedor', filial: 'Filial', filial_id: 'Código da filial', forma_pagamento: 'Forma de pagamento', data_emissao: 'Emissão', previsao_entrega: 'Previsão de entrega', data_recebimento: 'Recebimento', data_faturamento: 'Faturamento', data_prevista: 'Data prevista', observacoes: 'Observações', justificativa: 'Justificativa', criado_em: 'Criado em', atualizado_em: 'Atualizado em', ultimo_acesso: 'Último acesso', setor: 'Setor', perfil: 'Perfil', perfil_id: 'Código do perfil', sistema: 'Perfil de sistema', codigo: 'Código', operacao: 'Operação', entidade: 'Entidade', entidade_id: 'Registro', origem: 'Origem', resultado: 'Resultado', usuario_id: 'Código do usuário', troca_senha: 'Troca obrigatória de senha', carga_id: 'Carga', pedido_id: 'Pedido', comprovante: 'Comprovante', placa: 'Placa', veiculo: 'Veículo', motorista: 'Motorista', destino: 'Destino', tipo: 'Tipo', data: 'Data', total_itens: 'Itens' };
function valorDetalhe(chave, valor) {
    if (valor == null || valor === '') return '—';
    if (chave.endsWith('_centavos')) return moeda(valor);
    if (['ativo', 'sistema', 'troca_senha'].includes(chave)) return valor ? 'Sim' : 'Não';
    if (/^(data|criado_em|atualizado_em|ultimo_acesso|previsao_entrega)/.test(chave)) return data(valor);
    return nomesStatus[valor] || String(valor);
}
function detalhesConteudo(raiz, dados) {
    const lista = document.createElement('dl'); lista.className = 'detail-grid'; raiz.append(lista);
    for (const [chave, valor] of Object.entries(dados || {})) {
        if (/senha|token|cookie|csrf|hash|salt/i.test(chave)) continue;
        if (typeof valor === 'object' && valor !== null) continue;
        const dt = document.createElement('dt'); dt.textContent = rotulos[chave] || chave.replaceAll('_', ' ');
        const dd = document.createElement('dd'); dd.textContent = valorDetalhe(chave, valor); lista.append(dt, dd);
    }
    for (const [chave, valor] of Object.entries(dados || {})) {
        if (!valor || typeof valor !== 'object') continue;
        const secao = document.createElement('section'); secao.className = 'detail-section';
        const h = document.createElement('h3'); h.textContent = ({ itens: 'Itens', pedidos: 'Pedidos', produtos: 'Produtos', movimentacoes: 'Movimentações', reservas: 'Reservas', carga: 'Carga', faturamento: 'Faturamento', ultimos_pedidos: 'Últimos pedidos' })[chave] || chave.replaceAll('_', ' '); secao.append(h); raiz.append(secao);
        if (Array.isArray(valor)) {
            const destino = document.createElement('div'); secao.append(destino);
            const chaves = [...new Set(valor.flatMap(item => Object.keys(item)))].filter(c => !/senha|hash|salt|csrf|token/.test(c));
            tabela(destino, { colunas: chaves.map(c => ({ titulo: rotulos[c] || c.replaceAll('_', ' '), render: r => escapar(valorDetalhe(c, r[c])) })), registros: valor, vazio: 'Nenhum registro relacionado.' });
        } else detalhesConteudo(secao, valor);
    }
}
export function mostrarDetalhes(titulo, dados) {
    const dialog = abrirDialogo({ titulo, largo: true }); detalhesConteudo(dialog.querySelector('.dialog-body'), dados);
    return dialog;
}
export async function detalhar(rota, titulo) { return mostrarDetalhes(titulo, await api(rota)); }
export function mostrarSegredo(titulo, segredo) {
    const dialog = abrirDialogo({ titulo, descricao: 'Esta senha temporária será exibida somente agora. A troca será exigida no primeiro acesso.' });
    const p = document.createElement('p'); p.className = 'temporary-secret'; p.textContent = segredo;
    dialog.querySelector('.dialog-body').append(p);
    return new Promise(resolve => dialog.addEventListener('close', () => { p.textContent = ''; resolve(); }, { once: true }));
}

// Mantém filtros e página no endereço; a consulta paginada é executada no servidor.
export async function listagem(raiz, config) {
    const { recurso, colunas, acoes = [], ordens = [], filtros = [], busca = true, aoNovo, novoRotulo = 'Novo cadastro', novoPermitido = true } = config;
    const parametros = new URLSearchParams(location.hash.split('?')[1] || '');
    const form = document.createElement('form'); form.className = 'toolbar filters'; form.setAttribute('role', 'search');
    form.innerHTML = `${busca ? campo({ nome: 'busca', rotulo: 'Pesquisar', tipo: 'search', valor: parametros.get('busca') || '', placeholder: 'Código ou nome…' }) : ''}${filtros.map(f => campo({ ...f, valor: parametros.get(f.nome) || f.valor || '' })).join('')}${ordens.length ? campo({ nome: 'ordem', rotulo: 'Ordenar por', tipo: 'select', opcoes: ordens, valor: parametros.get('ordem') || ordens[0].valor }) + campo({ nome: 'direcao', rotulo: 'Direção', tipo: 'select', opcoes: [{ valor: 'asc', rotulo: 'Crescente' }, { valor: 'desc', rotulo: 'Decrescente' }], valor: parametros.get('direcao') || 'asc' }) : ''}<button class="button button-secondary" type="submit">${icone('busca')}Aplicar filtros</button>`;
    if (aoNovo && novoPermitido) { const novo = document.createElement('button'); novo.className = 'button button-primary'; novo.type = 'button'; novo.innerHTML = icone('mais') + escapar(novoRotulo); novo.addEventListener('click', () => Promise.resolve(aoNovo()).catch(e => notificar(e.message, 'erro'))); form.append(novo); }
    const area = document.createElement('div'); const rodape = document.createElement('div'); rodape.className = 'pagination'; raiz.append(form, area, rodape);
    let requisicao = 0;
    const atualizarEndereco = () => { const caminho = location.hash.split('?')[0]; history.replaceState(null, '', caminho + (parametros.size ? '?' + parametros.toString() : '')); };
    const carregar = async () => {
        const numero = ++requisicao; carregando(area); rodape.replaceChildren();
        const consulta = new URLSearchParams(parametros); consulta.set('pagina', consulta.get('pagina') || '1'); consulta.set('limite', '20');
        try {
            const resultado = config.carregar ? await config.carregar(consulta) : await api(recurso + (recurso.includes('?') ? '&' : '?') + consulta);
            if (numero !== requisicao || !area.isConnected) return;
            const itens = Array.isArray(resultado) ? resultado : resultado.itens;
            const total = Array.isArray(resultado) ? null : resultado.total;
            tabela(area, { colunas, registros: itens, acoes, vazio: config.vazio }); config.aoCarregar?.(resultado);
            const pagina = Number(consulta.get('pagina')); const haProxima = total == null ? itens.length === 20 : pagina * 20 < total;
            rodape.innerHTML = `<span>${total == null ? `${itens.length} registros nesta página` : `${total} registro${total === 1 ? '' : 's'}`}<span class="pagination-page"> · Página ${pagina}</span></span><div><button type="button" class="button button-secondary anterior"${pagina === 1 ? ' disabled' : ''}>${icone('voltar')}Anterior</button><button type="button" class="button button-secondary proxima"${haProxima ? '' : ' disabled'}>Próxima${icone('proximo')}</button></div>`;
            for (const [seletor, delta] of [['.anterior', -1], ['.proxima', 1]]) rodape.querySelector(seletor).addEventListener('click', () => { parametros.set('pagina', String(pagina + delta)); atualizarEndereco(); carregar(); });
        } catch (erro) { if (numero === requisicao && area.isConnected) erroTela(area, erro, carregar); }
    };
    form.addEventListener('submit', e => { e.preventDefault(); for (const [k, v] of new FormData(form)) { if (v) parametros.set(k, v); else parametros.delete(k); } parametros.set('pagina', '1'); atualizarEndereco(); carregar(); });
    await carregar(); return { recarregar: carregar };
}

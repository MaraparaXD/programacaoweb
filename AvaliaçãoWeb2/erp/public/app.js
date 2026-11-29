// Atalhos para elementos e formatação de valores 
const $ = id => document.getElementById(id);
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
let tokenCsrf = '';
let usuarioLogado = null;
let interfaceIniciada = false;

function possuiPermissao(codigo, acao = 'consultar') {
    return Boolean(usuarioLogado?.permissoes?.some(item => item.rotina === codigo && item.acao === acao));
}

// Envia requisições à API e transforma erros HTTP em mensagens legíveis
async function api(rota, metodo = 'GET', dados) {
    const opcoes = { method: metodo, credentials: 'same-origin' };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(metodo) && tokenCsrf) opcoes.headers = { 'X-CSRF-Token': tokenCsrf };
    if (dados !== undefined) {
        opcoes.headers = { ...opcoes.headers, 'Content-Type': 'application/json' };
        opcoes.body = JSON.stringify(dados);
    }
    const resposta = await fetch('/api' + rota, opcoes);
    const resultado = await resposta.json();
    if (resposta.status === 401) { document.body.classList.remove('authenticated'); usuarioLogado = null; }
    if (!resposta.ok) throw new Error(resultado.erro || 'Erro na operação.');
    return resultado;
}

async function entrarNaAplicacao(dados) {
    usuarioLogado = dados.usuario && typeof dados.usuario === 'object' ? dados.usuario : dados;
    tokenCsrf = dados.csrf || '';
    document.body.classList.add('authenticated');
    $('identidade-usuario').textContent = `${usuarioLogado.nome} · ${usuarioLogado.perfil}`;
    const rotasVisuais = { '#clientes': [302], '#fornecedores': [202], '#planos': [523], '#pedidos': [316, 336], '#recebimentos': [1301], '#cargas': [901], '#faturamentos': [1402, 1406], '#produtos': [203], '#movimentacoes': [1122], '#relatorios': [700] };
    for (const [link, codigos] of Object.entries(rotasVisuais)) {
        const visivel = codigos.some(codigo => possuiPermissao(codigo));
        document.querySelector(`[href="${link}"]`).hidden = !visivel;
        const secao = document.querySelector(link);
        if (secao) secao.hidden = !visivel;
    }
    $('administracao').hidden = !possuiPermissao(528, 'gerenciar');
    document.querySelector('[href="#administracao"]').hidden = !possuiPermissao(528, 'gerenciar');
    for (const [formulario, rotina] of [['form-cliente', 302], ['form-fornecedor', 202], ['form-plano', 523], ['form-pedido', 316], ['form-recebimento', 1301], ['form-carga', 901], ['form-produto', 203], ['form-movimento', 1122], ['form-ajuste', 1122]]) {
        const form = $(formulario);
        if (form) form.hidden = !possuiPermissao(rotina, 'criar');
    }
    $('troca-senha').close?.();
    if (usuarioLogado.troca_senha) $('troca-senha').showModal();
    if (!interfaceIniciada) {
        interfaceIniciada = true;
        await iniciar();
    } else {
        await atualizarTudo();
    }
}

async function validarSessao() {
    try {
        const resposta = await fetch('/api/auth/session', { credentials: 'same-origin' });
        const estado = await resposta.json();
        if (estado.autenticado) {
            tokenCsrf = estado.csrf;
            await entrarNaAplicacao({ ...estado, usuario: estado.usuario });
        }
    } catch { /* O formulário de login continua disponível durante indisponibilidade da API. */ }
}

async function carregarAdministracao() {
    if (!$('administracao') || $('administracao').hidden) return;
    const filtrosAuditoria = new URLSearchParams(new FormData($('filtros-auditoria')));
    for (const [chave, valor] of [...filtrosAuditoria]) if (!valor) filtrosAuditoria.delete(chave);
    const [usuarios, perfis, rotinas, auditoria, filiais] = await Promise.all([
        api('/admin/usuarios'), api('/admin/perfis'), api('/admin/catalogo'), api('/admin/auditoria' + (filtrosAuditoria.size ? '?' + filtrosAuditoria : '')), api('/filiais')
    ]);
    const listaUsuarios = $('lista-usuarios-admin'); listaUsuarios.replaceChildren();
    for (const usuario of usuarios) {
        const linha = listaUsuarios.insertRow();
        for (const valor of [usuario.nome, usuario.usuario, usuario.perfil, usuario.ativo ? 'Ativo' : 'Inativo', usuario.ultimo_acesso || '—']) celula(linha, valor);
        const acoes = linha.insertCell();
        const redefinir = document.createElement('button'); redefinir.textContent = 'Redefinir senha'; redefinir.className = 'secondary';
        redefinir.addEventListener('click', async () => { const r = await api(`/admin/usuarios/${usuario.id}/senha`, 'POST', {}); alert(`Senha temporária (será exigida troca no próximo acesso): ${r.senha_temporaria}`); });
        const editarUsuario = document.createElement('button'); editarUsuario.textContent = 'Editar'; editarUsuario.className = 'secondary';
        editarUsuario.addEventListener('click', async () => {
            const nome = prompt('Nome completo:', usuario.nome); if (nome === null) return;
            const perfilTexto = perfis.filter(item => item.ativo).map(item => `${item.id}: ${item.nome}`).join('\n');
            const perfilId = prompt(`ID do perfil:\n${perfilTexto}`, String(usuario.perfil_id)); if (perfilId === null) return;
            await api(`/admin/usuarios/${usuario.id}`, 'PUT', { ...usuario, nome, perfil_id: Number(perfilId) }); await carregarAdministracao();
        });
        const revogar = document.createElement('button'); revogar.textContent = 'Revogar sessões'; revogar.className = 'secondary';
        revogar.addEventListener('click', async () => { await api(`/admin/usuarios/${usuario.id}/sessoes`, 'DELETE'); mensagem('Sessões revogadas.'); });
        const alternar = document.createElement('button'); alternar.textContent = usuario.ativo ? 'Desativar' : 'Ativar'; alternar.className = 'secondary';
        alternar.addEventListener('click', async () => { await api(`/admin/usuarios/${usuario.id}`, 'PUT', { ...usuario, ativo: !usuario.ativo }); await carregarAdministracao(); });
        const escopo = document.createElement('button'); escopo.textContent = 'Filiais'; escopo.className = 'secondary';
        escopo.addEventListener('click', async () => {
            const atual = await api(`/admin/usuarios/${usuario.id}/filiais`);
            const nomes = atual.filiais.map(f => `${f.id} ${f.nome}`).join(', ');
            const entrada = prompt(`IDs de filiais permitidas, separados por vírgula. Disponíveis: ${nomes}`, atual.ids.join(','));
            if (entrada !== null) { const ids = entrada.trim() ? entrada.split(',').map(item => Number(item.trim())) : []; await api(`/admin/usuarios/${usuario.id}/filiais`, 'PUT', { filiais: ids }); }
        });
        acoes.append(editarUsuario, redefinir, alternar, escopo, revogar);
    }
    const listaPerfis = $('lista-perfis-admin'); listaPerfis.replaceChildren();
    for (const perfil of perfis) {
        const linha = listaPerfis.insertRow();
        for (const valor of [perfil.nome, perfil.usuarios, perfil.ativo ? 'Ativo' : 'Inativo']) celula(linha, valor);
        const acoes = linha.insertCell();
        const clonar = document.createElement('button'); clonar.textContent = 'Clonar'; clonar.className = 'secondary';
        clonar.addEventListener('click', async () => { const nome = prompt('Nome do novo perfil:'); if (nome) { await api(`/admin/perfis/${perfil.id}/clonar`, 'POST', { nome }); await carregarAdministracao(); } });
        const alternar = document.createElement('button'); alternar.textContent = perfil.ativo ? 'Desativar' : 'Ativar'; alternar.className = 'secondary';
        alternar.disabled = perfil.codigo === 'administrador';
        alternar.addEventListener('click', async () => { await api(`/admin/perfis/${perfil.id}`, 'PUT', { ...perfil, ativo: !perfil.ativo }); await carregarAdministracao(); });
        const editarPerfil = document.createElement('button'); editarPerfil.textContent = 'Editar'; editarPerfil.className = 'secondary';
        editarPerfil.addEventListener('click', async () => { const nome = prompt('Nome do perfil:', perfil.nome); if (nome !== null) { const descricao = prompt('Descrição:', perfil.descricao); if (descricao !== null) { await api(`/admin/perfis/${perfil.id}`, 'PUT', { ...perfil, nome, descricao }); await carregarAdministracao(); } } });
        const excluirPerfil = document.createElement('button'); excluirPerfil.textContent = 'Excluir'; excluirPerfil.className = 'danger'; excluirPerfil.disabled = Boolean(perfil.sistema) || Number(perfil.usuarios) > 0;
        excluirPerfil.addEventListener('click', async () => { if (confirm(`Excluir o perfil ${perfil.nome}?`)) { await api(`/admin/perfis/${perfil.id}`, 'DELETE', {}); await carregarAdministracao(); } });
        acoes.append(clonar, editarPerfil, alternar, excluirPerfil);
    }
    for (const seletor of [$('perfil-novo-usuario'), $('perfil-matriz')]) {
        const valorAtual = seletor.value; seletor.replaceChildren();
        for (const perfil of perfis.filter(item => item.ativo)) { const opcao = new Option(perfil.nome, perfil.id); seletor.add(opcao); }
        if ([...seletor.options].some(o => o.value === valorAtual)) seletor.value = valorAtual;
    }
    const usuarioMatriz = $('usuario-matriz'); const usuarioSelecionado = usuarioMatriz.value; usuarioMatriz.replaceChildren();
    for (const usuario of usuarios) usuarioMatriz.add(new Option(`${usuario.nome} · ${usuario.usuario}`, usuario.id));
    if ([...usuarioMatriz.options].some(opcao => opcao.value === usuarioSelecionado)) usuarioMatriz.value = usuarioSelecionado;
    const seletorFiliais = $('filiais-novo-usuario'); seletorFiliais.replaceChildren();
    for (const filial of filiais) seletorFiliais.add(new Option(`${filial.nome} · ${filial.cidade || filial.uf || ''}`, filial.id));
    const listaRotinas = $('lista-rotinas-admin'); listaRotinas.replaceChildren();
    for (const rotina of rotinas) { const linha = listaRotinas.insertRow(); for (const valor of [rotina.codigo, rotina.nome, rotina.modulo, rotina.permissoes || '']) celula(linha, valor); }
    const listaAuditoria = $('lista-auditoria'); listaAuditoria.replaceChildren();
    for (const item of auditoria) { const linha = listaAuditoria.insertRow(); for (const valor of [item.criado_em, item.usuario || 'Sistema', item.operacao, `${item.entidade} ${item.entidade_id || ''}`, item.resultado]) celula(linha, valor); }
    await carregarMatriz();
}

async function carregarMatriz() {
    const alvo = $('tipo-matriz').value;
    const seletor = alvo === 'perfil' ? $('perfil-matriz') : $('usuario-matriz');
    if (!seletor.value) return;
    const matriz = await api(alvo === 'perfil' ? `/admin/perfis/${seletor.value}/permissoes` : `/admin/usuarios/${seletor.value}/permissoes`);
    const grade = $('matriz-permissoes'); grade.replaceChildren();
    for (const item of matriz) {
        const rotulo = document.createElement('label'); rotulo.className = 'permission-item';
        const caixa = document.createElement('input'); caixa.type = 'checkbox'; caixa.dataset.permissao = item.permissao_id; caixa.checked = Boolean(item.permitido);
        caixa.disabled = alvo === 'perfil' && Number($('perfil-matriz').value) === 1;
        rotulo.append(caixa, document.createTextNode(`${item.codigo} · ${item.rotina}: ${item.acao}`)); grade.append(rotulo);
    }
}

// Exibe feedback de sucesso ou de erro na página
function mensagem(texto, erro = false) {
    const aviso = $('mensagem');
    aviso.textContent = texto;
    aviso.className = erro ? 'erro' : '';
    aviso.hidden = !texto;
}

// Cria uma célula utilizando texto, sem interpretar HTML vindo do banco
function celula(linha, texto) {
    const td = linha.insertCell();
    td.textContent = texto;
    return td;
}

// Exibe uma mensagem quando não há registros
function tabelaVazia(tabela, colunas, texto) {
    const td = celula(tabela.insertRow(), texto);
    td.colSpan = colunas;
    td.className = 'empty';
}

// Carrega o catálogo a partir do banco e monta as linhas da tabela
async function carregarProdutos(busca = '') {
    const produtos = await api('/produtos?nome=' + encodeURIComponent(busca));
    const tabela = $('lista-produtos');
    tabela.replaceChildren();
    if (!produtos.length) tabelaVazia(tabela, 6, 'Nenhum produto encontrado.');
    for (const produto of produtos) {
        const linha = tabela.insertRow();
        celula(linha, produto.nome);
        celula(linha, produto.categoria);
        celula(linha, moeda.format(produto.preco_centavos / 100));
        celula(linha, produto.estoque_disponivel);
        const baixo = produto.estoque <= produto.estoque_minimo;
        const status = document.createElement('span');
        status.className = !produto.ativo ? 'stock low' : baixo ? 'stock low' : 'stock';
        status.textContent = !produto.ativo ? 'Inativo' : baixo ? 'Estoque baixo' : 'Disponível';
        linha.insertCell().append(status);
        const acoes = linha.insertCell();
        acoes.className = 'actions';
        for (const nome of ['Detalhes', 'Editar', 'Excluir']) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.textContent = nome;
            botao.dataset.id = produto.id;
            botao.dataset.acao = nome.toLowerCase();
            botao.className = nome === 'Excluir' ? 'danger' : 'secondary';
            botao.hidden = nome === 'Detalhes' ? !possuiPermissao(203) : nome === 'Editar' ? !possuiPermissao(203, 'editar') : !possuiPermissao(203, 'excluir');
            acoes.append(botao);
        }
    }
}

// Preenche um seletor com registros recebidos da API
function preencherSelect(id, registros) {
    const select = $(id);
    select.replaceChildren(new Option('Selecione', ''));
    for (const registro of registros) select.add(new Option(registro.nome, registro.id));
}

// Atualiza os seletores de categorias e produtos sem dados fixos no HTML
async function carregarSeletores() {
    preencherSelect('categoria', await api('/categorias'));
    preencherSelect('mov-produto', await api('/produtos'));
    preencherSelect('ajuste-produto', await api('/produtos'));
    const fornecedores = possuiPermissao(202) ? await api('/fornecedores') : [];
    const selectFornecedor = $('produto-fornecedor');
    selectFornecedor.replaceChildren(new Option('Sem fornecedor', ''));
    for (const fornecedor of fornecedores.filter(item => item.ativo)) selectFornecedor.add(new Option(fornecedor.nome_fantasia || fornecedor.razao_social, fornecedor.id));
}

// Atualiza os indicadores calculados pelo banco de dados
async function carregarResumo() {
    const filtro = new URLSearchParams(new FormData($('filtros-relatorio')));
    for (const [chave, valor] of [...filtro]) if (!valor) filtro.delete(chave);
    const resumo = await api('/relatorio' + (filtro.size ? '?' + filtro.toString() : ''));
    const financeiro = possuiPermissao(700, 'consultar_financeiro');
    $('total-produtos').textContent = resumo.produtos;
    $('total-unidades').textContent = resumo.unidades;
    $('total-baixo').textContent = resumo.estoque_baixo;
    $('total-vendas').textContent = financeiro ? moeda.format(resumo.faturamento_centavos / 100) : 'Restrito';
    $('total-clientes').textContent = resumo.clientes;
    $('total-fornecedores').textContent = resumo.fornecedores;
    $('total-pendentes').textContent = resumo.pedidos_pendentes;
    $('total-liberados').textContent = resumo.pedidos_liberados;
    $('total-faturados').textContent = resumo.pedidos_faturados;
    $('valor-estoque').textContent = financeiro ? moeda.format(resumo.estoque_valor_centavos / 100) : 'Restrito';
    const categorias = $('vendas-categoria'); categorias.replaceChildren();
    if (!resumo.vendas_categoria.length) tabelaVazia(categorias, 2, 'Sem vendas faturadas no período.');
    for (const categoria of resumo.vendas_categoria) {
        const l = categorias.insertRow(); celula(l, categoria.categoria); celula(l, financeiro ? moeda.format(categoria.valor_centavos / 100) : 'Restrito');
    }
    const maisVendidos = $('mais-vendidos'); maisVendidos.replaceChildren();
    if (!resumo.mais_vendidos.length) tabelaVazia(maisVendidos, 3, 'Sem produtos faturados no período.');
    for (const produto of resumo.mais_vendidos) {
        const l = maisVendidos.insertRow(); celula(l, produto.nome); celula(l, produto.quantidade); celula(l, financeiro ? moeda.format(produto.valor_centavos / 100) : 'Restrito');
    }
}

// Renderiza o histórico de movimentações retornado pelo servidor
async function carregarMovimentos() {
    const movimentos = await api('/movimentacoes');
    const tabela = $('lista-movimentos');
    tabela.replaceChildren();
    if (!movimentos.length) tabelaVazia(tabela, 5, 'Nenhuma movimentação registrada.');
    for (const movimento of movimentos) {
        const linha = tabela.insertRow();
        celula(linha, movimento.produto);
        const tipo = { venda: 'Venda avulsa', entrada: 'Entrada', ajuste_entrada: 'Ajuste de entrada', ajuste_saida: 'Ajuste de saída', recebimento: 'Recebimento', faturamento: 'Faturamento' }[movimento.tipo] || movimento.tipo;
        celula(linha, tipo);
        celula(linha, movimento.quantidade);
        celula(linha, moeda.format(movimento.preco_centavos / 100));
        celula(linha, movimento.data);
    }
}

// Recarrega os dados após operações, sem atualização manual
async function atualizarTudo() {
    const tarefas = [];
    if (possuiPermissao(203)) { tarefas.push(carregarProdutos($('busca').value), carregarSeletores()); }
    if (possuiPermissao(700)) tarefas.push(carregarResumo());
    if (possuiPermissao(1122)) tarefas.push(carregarMovimentos());
    tarefas.push(carregarRotinas());
    await Promise.all(tarefas);
    await carregarAdministracao();
}

// Preenche os cadastros e listas dos módulos comerciais.
async function carregarRotinas() {
    const filtros = new URLSearchParams(new FormData($('filtros-pedidos')));
    const busca = filtros.get('cliente');
    filtros.delete('cliente');
    if (busca) {
        if (/^\d+$/.test(busca.trim())) filtros.set('numero', busca.trim());
        else filtros.set('cliente', busca.trim());
    }
    for (const [chave, valor] of [...filtros]) if (!valor) filtros.delete(chave);
    const consultaPedidos = filtros.size ? '/pedidos?' + filtros.toString() : '/pedidos';
    const consultaPedidosPermitida = possuiPermissao(316) || possuiPermissao(336);
    const [clientes, fornecedores, planos, vendedores, filiais, pedidos, pedidosParaCarga, recebimentos, cargas, faturamentos, produtos] = await Promise.all([
        possuiPermissao(302) ? api('/clientes') : [], possuiPermissao(202) ? api('/fornecedores') : [],
        possuiPermissao(523) ? api('/planos-pagamento') : [], possuiPermissao(302) ? api('/vendedores') : [], possuiPermissao(302) ? api('/filiais') : [],
        consultaPedidosPermitida ? api(consultaPedidos) : { itens: [] }, possuiPermissao(901) ? api('/pedidos?sem_carga=1&status=liberado') : { itens: [] },
        possuiPermissao(1301) ? api('/recebimentos') : [], possuiPermissao(901) ? api('/cargas') : [],
        possuiPermissao(1402) ? api('/faturamentos') : [], possuiPermissao(203) ? api('/produtos') : []
    ]);
    const preencher = (id, registros, rotulo) => {
        const select = $(id);
        select.replaceChildren(new Option('Selecione', ''));
        for (const registro of registros) select.add(new Option(rotulo(registro), registro.id));
    };
    preencher('cliente-plano', planos, p => p.descricao);
    preencher('pedido-cliente', clientes.filter(c => c.ativo), c => c.nome);
    preencher('pedido-filial', filiais.filter(f => f.ativo), f => f.nome);
    preencher('pedido-vendedor', vendedores.filter(v => v.ativo), v => v.nome);
    preencher('filtro-vendedor', vendedores, v => v.nome);
    preencher('pedido-plano', planos.filter(p => p.ativo), p => p.descricao);
    preencher('recebimento-fornecedor', fornecedores.filter(f => f.ativo), f => f.nome_fantasia || f.razao_social);
    preencher('carga-pedidos', pedidosParaCarga.itens, p => `#${p.id} · ${p.cliente} · ${moeda.format(p.total_centavos / 100)}`);
    const corpoClientes = $('lista-clientes');
    corpoClientes.replaceChildren();
    for (const c of clientes) {
        const l = corpoClientes.insertRow(); celula(l, c.id); celula(l, c.nome); celula(l, c.documento); celula(l, c.cidade || '—');
        celula(l, c.plano_pagamento || '—'); celula(l, c.ativo ? 'Ativo' : 'Inativo');
        acoesCadastro(l.insertCell(), 'clientes', c.id, c.ativo);
    }
    if (!clientes.length) tabelaVazia(corpoClientes, 7, 'Nenhum cliente cadastrado.');
    const corpoFornecedores = $('lista-fornecedores');
    corpoFornecedores.replaceChildren();
    for (const f of fornecedores) {
        const l = corpoFornecedores.insertRow(); celula(l, f.id); celula(l, f.nome_fantasia || f.razao_social); celula(l, f.cnpj); celula(l, f.cidade || '—'); celula(l, f.ativo ? 'Ativo' : 'Inativo');
        acoesCadastro(l.insertCell(), 'fornecedores', f.id, f.ativo);
    }
    if (!fornecedores.length) tabelaVazia(corpoFornecedores, 6, 'Nenhum fornecedor cadastrado.');
    const corpoPlanos = $('lista-planos');
    corpoPlanos.replaceChildren();
    for (const p of planos) {
        const l = corpoPlanos.insertRow(); celula(l, p.codigo); celula(l, p.descricao); celula(l, p.parcelas); celula(l, p.prazo_dias + ' dias'); celula(l, p.ativo ? 'Ativo' : 'Inativo');
        acoesCadastro(l.insertCell(), 'planos-pagamento', p.id, p.ativo);
    }
    if (!planos.length) tabelaVazia(corpoPlanos, 6, 'Nenhum plano cadastrado.');
    const corpoPedidos = $('lista-pedidos');
    corpoPedidos.replaceChildren();
    for (const p of pedidos.itens) {
        const l = corpoPedidos.insertRow(); celula(l, '#' + p.id); celula(l, p.data_emissao); celula(l, p.cliente); celula(l, p.vendedor);
        celula(l, moeda.format(p.total_centavos / 100)); celula(l, p.status);
        const td = l.insertCell(); td.className = 'actions';
        const acoes = p.status === 'rascunho' ? [['detalhes', 'Detalhes'], ['editar', 'Editar'], ['confirmar', 'Confirmar'], ['cancelar', 'Cancelar']]
            : p.status === 'pendente' ? [['detalhes', 'Detalhes'], ['editar', 'Editar'], ['liberar', 'Liberar'], ['cancelar', 'Cancelar']]
                : p.status === 'liberado' ? [['detalhes', 'Detalhes'], ...(!p.carga_id ? [['faturar', 'Faturar']] : []), ['cancelar', 'Cancelar']]
                    : [['detalhes', 'Detalhes']];
        for (const [acao, rotulo] of acoes) {
            const b = document.createElement('button'); b.type = 'button'; b.className = acao === 'cancelar' ? 'danger' : 'secondary';
            const codigo = acao === 'faturar' ? 1406 : 336;
            const permissao = acao === 'detalhes' ? 'consultar' : acao === 'editar' ? 'editar' : acao;
            b.hidden = !possuiPermissao(codigo, permissao);
            b.textContent = rotulo; b.dataset.pedidoId = p.id; b.dataset.acaoPedido = acao; td.append(b);
        }
    }
    if (!pedidos.itens.length) tabelaVazia(corpoPedidos, 7, 'Nenhum pedido corresponde aos filtros.');
    const corpoRecebimentos = $('lista-recebimentos'); corpoRecebimentos.replaceChildren();
    for (const r of recebimentos) {
        const l = corpoRecebimentos.insertRow(); celula(l, '#' + r.id); celula(l, r.fornecedor); celula(l, r.documento);
        celula(l, r.data_recebimento); celula(l, r.status); celula(l, moeda.format(r.total_centavos / 100));
        const detalheRecebimento = botaoAcao(l.insertCell(), 'Detalhes', 'detalheRecebimento', r.id); detalheRecebimento.hidden = !possuiPermissao(1301);
    }
    if (!recebimentos.length) tabelaVazia(corpoRecebimentos, 7, 'Nenhum recebimento registrado.');
    const corpoCargas = $('lista-cargas'); corpoCargas.replaceChildren();
    for (const c of cargas) {
        const l = corpoCargas.insertRow(); celula(l, '#' + c.id); celula(l, c.motorista); celula(l, c.destino); celula(l, c.data_prevista); celula(l, c.status); celula(l, c.pedidos.length);
        const td = l.insertCell(); td.className = 'actions';
        const detalheCarga = botaoAcao(td, 'Detalhes', 'detalheCarga', c.id); detalheCarga.hidden = !possuiPermissao(901);
        const acao = c.status === 'aberta' ? 'separar' : c.status === 'em_separacao' ? 'conferir' : c.status === 'conferida' ? 'faturar' : null;
        if (acao) { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary'; b.textContent = ({ separar: 'Iniciar separação', conferir: 'Conferir', faturar: 'Faturar carga' })[acao]; b.dataset.cargaId = c.id; b.dataset.acaoCarga = acao; td.append(b); }
        if (['aberta', 'em_separacao'].includes(c.status)) { const cancelar = botaoAcao(td, 'Cancelar carga', 'cancelarCarga', c.id); cancelar.className = 'danger'; cancelar.hidden = !possuiPermissao(901, 'cancelar'); }
        for (const botao of td.querySelectorAll('[data-acao-carga]')) botao.hidden = !possuiPermissao(botao.dataset.acaoCarga === 'faturar' ? 1402 : 901, botao.dataset.acaoCarga);
    }
    if (!cargas.length) tabelaVazia(corpoCargas, 7, 'Nenhuma carga registrada.');
    const corpoFaturamentos = $('lista-faturamentos'); corpoFaturamentos.replaceChildren();
    for (const f of faturamentos) {
        const l = corpoFaturamentos.insertRow(); celula(l, f.comprovante); celula(l, '#' + f.pedido_id); celula(l, f.cliente);
        celula(l, f.data_faturamento); celula(l, moeda.format(f.valor_centavos / 100));
        const detalheFaturamento = botaoAcao(l.insertCell(), 'Detalhes', 'detalheFaturamento', f.id); detalheFaturamento.hidden = !possuiPermissao(1402);
    }
    if (!faturamentos.length) tabelaVazia(corpoFaturamentos, 6, 'Nenhum faturamento registrado.');
}

function botaoAcao(celulaAcao, rotulo, propriedade, id) {
    const botao = document.createElement('button');
    botao.type = 'button'; botao.className = 'secondary'; botao.textContent = rotulo;
    botao.dataset[propriedade] = id; celulaAcao.classList.add('actions'); celulaAcao.append(botao);
    return botao;
}

function acoesCadastro(celulaAcao, modulo, id, ativo) {
    const rotina = { clientes: 302, fornecedores: 202, 'planos-pagamento': 523 }[modulo];
    const detalhes = botaoAcao(celulaAcao, 'Detalhes', 'detalheModulo', `${modulo}:${id}`); detalhes.hidden = !possuiPermissao(rotina);
    const editar = botaoAcao(celulaAcao, 'Editar', 'editarModulo', `${modulo}:${id}`); editar.hidden = !possuiPermissao(rotina, 'editar');
    const status = botaoAcao(celulaAcao, ativo ? 'Inativar' : 'Ativar', 'statusModulo', `${modulo}:${id}:${ativo ? 0 : 1}`); status.hidden = !possuiPermissao(rotina, 'editar');
    const excluir = botaoAcao(celulaAcao, 'Excluir', 'excluirModulo', `${modulo}:${id}`);
    excluir.className = 'danger';
    excluir.hidden = !possuiPermissao(rotina, 'excluir');
}

// Cria uma linha de item no pedido com produto, saldo, quantidade e desconto.
async function adicionarItemPedido(item = {}) {
    const produtos = await api('/produtos');
    const linha = $('itens-pedido').insertRow();
    const produto = document.createElement('select'); produto.required = true;
    produto.add(new Option('Selecione', ''));
    for (const p of produtos.filter(item => item.ativo)) produto.add(new Option(`${p.id} · ${p.nome}`, p.id));
    const disponivel = document.createElement('td'); disponivel.textContent = '—';
    const originalId = Number(item.produto_id || 0);
    const atualizarDisponivel = () => {
        const p = produtos.find(registro => registro.id === Number(produto.value));
        disponivel.textContent = p ? p.estoque_disponivel + (produto.value === String(originalId) ? Number(item.quantidade || 0) : 0) : '—';
        linha.dataset.precoCentavos = p ? p.preco_centavos : '0';
        recalcularPedido();
    };
    produto.addEventListener('change', atualizarDisponivel);
    if (originalId) produto.value = String(originalId);
    linha.insertCell().append(produto); linha.insertCell().replaceWith(disponivel);
    const qtd = document.createElement('input'); qtd.type = 'number'; qtd.min = '1'; qtd.step = '1'; qtd.value = item.quantidade || 1; qtd.required = true;
    linha.insertCell().append(qtd);
    const preco = document.createElement('td'); linha.insertCell().replaceWith(preco);
    const desconto = document.createElement('input'); desconto.type = 'number'; desconto.min = '0'; desconto.max = '50'; desconto.step = '1'; desconto.value = item.desconto_percentual || 0;
    linha.insertCell().append(desconto);
    const total = document.createElement('td'); linha.insertCell().replaceWith(total);
    const remover = document.createElement('button'); remover.type = 'button'; remover.className = 'danger'; remover.textContent = 'Remover';
    remover.addEventListener('click', () => { linha.remove(); recalcularPedido(); }); linha.insertCell().append(remover);
    qtd.addEventListener('input', recalcularPedido); desconto.addEventListener('input', recalcularPedido);
    linha.dataset.item = 'pedido';
    atualizarDisponivel();
}

function recalcularPedido() {
    let subtotal = 0; let totalPedido = 0;
    for (const linha of $('itens-pedido').rows) {
        const quantidade = Number(linha.cells[2].querySelector('input').value || 0);
        const preco = Number(linha.dataset.precoCentavos || 0);
        const desconto = Number(linha.cells[4].querySelector('input').value || 0);
        const bruto = quantidade * preco;
        const totalItem = Math.round(bruto * (100 - desconto) / 100);
        linha.cells[3].textContent = moeda.format(preco / 100);
        linha.cells[5].textContent = moeda.format(totalItem / 100);
        subtotal += bruto; totalPedido += totalItem;
    }
    $('pedido-subtotal').textContent = moeda.format(subtotal / 100);
    $('pedido-total').textContent = moeda.format(totalPedido / 100);
}

// Converte valores monetários em reais para centavos inteiros.
function centavos(valor) { return Math.round(Number(valor || 0) * 100); }

async function salvarCliente(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    const id = f.get('id');
    try {
        await api(id ? `/clientes/${id}` : '/clientes', id ? 'PUT' : 'POST', {
            nome: f.get('nome'), nome_fantasia: f.get('nome_fantasia'), tipo_pessoa: f.get('tipo_pessoa'), documento: f.get('documento'),
            telefone: f.get('telefone'), email: f.get('email'), endereco: f.get('endereco'), numero: f.get('numero'), bairro: f.get('bairro'),
            cidade: f.get('cidade'), uf: f.get('uf'), cep: f.get('cep'), limite_credito_centavos: centavos(f.get('limite')),
            plano_pagamento_id: f.get('plano_pagamento_id') ? Number(f.get('plano_pagamento_id')) : null, ativo: f.get('ativo') === 'true'
        });
        evento.currentTarget.reset(); $('salvar-cliente').textContent = 'Cadastrar cliente'; await atualizarTudo(); mensagem(id ? 'Cliente atualizado.' : 'Cliente cadastrado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarFornecedor(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    const id = f.get('id'); const dados = Object.fromEntries(f); delete dados.id; dados.ativo = f.get('ativo') === 'true';
    try {
        await api(id ? `/fornecedores/${id}` : '/fornecedores', id ? 'PUT' : 'POST', dados); evento.currentTarget.reset();
        $('salvar-fornecedor').textContent = 'Cadastrar fornecedor'; await atualizarTudo(); mensagem(id ? 'Fornecedor atualizado.' : 'Fornecedor cadastrado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarPlano(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    const id = f.get('id');
    try {
        await api(id ? `/planos-pagamento/${id}` : '/planos-pagamento', id ? 'PUT' : 'POST', {
            codigo: f.get('codigo'), descricao: f.get('descricao'), parcelas: Number(f.get('parcelas')),
            prazo_dias: Number(f.get('prazo_dias')), ativo: f.get('ativo') === 'true'
        });
        evento.currentTarget.reset(); $('salvar-plano').textContent = 'Cadastrar plano'; await atualizarTudo(); mensagem(id ? 'Plano atualizado.' : 'Plano cadastrado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarPedido(evento) {
    evento.preventDefault();
    const f = new FormData(evento.currentTarget);
    const id = f.get('id');
    const itens = [...$('itens-pedido').rows].map(l => ({ produto_id: Number(l.cells[0].querySelector('select').value), quantidade: Number(l.cells[2].querySelector('input').value), desconto_percentual: Number(l.cells[4].querySelector('input').value) }));
    try {
        await api(id ? `/pedidos/${id}` : '/pedidos', id ? 'PUT' : 'POST', {
            cliente_id: Number(f.get('cliente_id')), filial_id: Number(f.get('filial_id')), vendedor_id: Number(f.get('vendedor_id')),
            plano_pagamento_id: Number(f.get('plano_pagamento_id')), forma_pagamento: f.get('forma_pagamento'),
            previsao_entrega: f.get('previsao_entrega') || null, observacoes: f.get('observacoes'), itens
        });
        evento.currentTarget.reset(); $('itens-pedido').replaceChildren(); recalcularPedido(); $('salvar-pedido').textContent = 'Salvar rascunho';
        await atualizarTudo(); mensagem(id ? 'Pedido atualizado.' : 'Pedido salvo como rascunho.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarRecebimento(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    const itens = [...$('itens-recebimento').rows].map(l => ({
        produto_id: Number(l.cells[0].querySelector('select').value),
        quantidade: Number(l.cells[1].querySelector('input').value),
        custo_unitario_centavos: centavos(l.cells[2].querySelector('input').value)
    }));
    try {
        await api('/recebimentos', 'POST', { fornecedor_id: Number(f.get('fornecedor_id')), documento: f.get('documento'),
            data_recebimento: f.get('data_recebimento') || undefined, observacoes: f.get('observacoes'), confirmar: true, itens });
        evento.currentTarget.reset(); $('itens-recebimento').replaceChildren(); await adicionarItemRecebimento();
        await atualizarTudo(); mensagem('Recebimento confirmado e estoque atualizado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function adicionarItemRecebimento(item = {}) {
    const produtos = await api('/produtos');
    const linha = $('itens-recebimento').insertRow();
    const produto = document.createElement('select'); produto.required = true; produto.add(new Option('Selecione', ''));
    for (const p of produtos.filter(registro => registro.ativo)) produto.add(new Option(`${p.id} · ${p.nome}`, p.id));
    if (item.produto_id) produto.value = item.produto_id;
    linha.insertCell().append(produto);
    for (const [valor, min, step] of [[item.quantidade || 1, 1, 1], [item.custo_unitario_centavos === undefined ? '' : (item.custo_unitario_centavos / 100).toFixed(2), 0, 0.01]]) {
        const input = document.createElement('input'); input.type = 'number'; input.min = min; input.step = step; input.value = valor; input.required = true;
        linha.insertCell().append(input);
    }
    const remover = document.createElement('button'); remover.type = 'button'; remover.className = 'danger'; remover.textContent = 'Remover';
    remover.addEventListener('click', () => linha.remove()); linha.insertCell().append(remover);
}

async function salvarCarga(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    try {
        await api('/cargas', 'POST', { pedido_ids: [...$('carga-pedidos').selectedOptions].filter(o => o.value).map(o => Number(o.value)), motorista: f.get('motorista'), veiculo: f.get('veiculo'), placa: f.get('placa'), destino: f.get('destino'), data_prevista: f.get('data_prevista') || undefined });
        evento.currentTarget.reset(); await atualizarTudo(); mensagem('Carga criada.');
    } catch (erro) { mensagem(erro.message, true); }
}

function mostrarDetalhes(titulo, dados) {
    $('titulo-detalhes').textContent = titulo;
    const conteudo = $('conteudo-detalhes'); conteudo.replaceChildren();
    const lista = document.createElement('dl');
    for (const [chave, valor] of Object.entries(dados)) {
        const nome = document.createElement('dt'); nome.textContent = chave.replaceAll('_', ' ');
        const detalhe = document.createElement('dd'); detalhe.textContent = valor === null ? '—'
            : typeof valor === 'object' ? JSON.stringify(valor, null, 2) : String(valor);
        lista.append(nome, detalhe);
    }
    conteudo.append(lista); $('detalhes-registro').showModal();
}

const rotasDetalhe = {
    clientes: '/clientes/', fornecedores: '/fornecedores/', 'planos-pagamento': '/planos-pagamento/',
    pedidos: '/pedidos/', recebimentos: '/recebimentos/', cargas: '/cargas/', faturamentos: '/faturamentos/', produtos: '/produtos/'
};

async function abrirDetalhe(modulo, id) {
    try {
        const registro = await api(rotasDetalhe[modulo] + id);
        mostrarDetalhes(`${modulo.replaceAll('-', ' ')} · ${id}`, registro);
    } catch (erro) { mensagem(erro.message, true); }
}

async function editarCadastro(modulo, id) {
    const formulario = $(modulo === 'clientes' ? 'form-cliente' : modulo === 'fornecedores' ? 'form-fornecedor' : 'form-plano');
    const botao = modulo === 'clientes' ? 'salvar-cliente' : modulo === 'fornecedores' ? 'salvar-fornecedor' : 'salvar-plano';
    try {
        const registro = await api(rotasDetalhe[modulo] + id);
        const valores = { ...registro, ativo: Boolean(registro.ativo), limite: registro.limite_credito_centavos === undefined ? '' : (registro.limite_credito_centavos / 100).toFixed(2) };
        for (const campo of formulario.elements) {
            if (!campo.name || !(campo.name in valores)) continue;
            campo.value = typeof valores[campo.name] === 'boolean' ? String(valores[campo.name]) : valores[campo.name] ?? '';
        }
        $(botao).textContent = 'Salvar alterações';
        formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
        mensagem(`Editando ${modulo.replaceAll('-', ' ')} ${id}.`);
    } catch (erro) { mensagem(erro.message, true); }
}

async function excluirCadastro(modulo, id) {
    if (!confirm(`Excluir ${modulo.replaceAll('-', ' ')} ${id}? Se houver dependências, o servidor bloqueará a exclusão.`)) return;
    try {
        const resultado = await api(rotasDetalhe[modulo] + id, 'DELETE');
        await atualizarTudo(); mensagem(resultado.mensagem || 'Registro excluído.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function alterarStatusCadastro(modulo, id, ativo) {
    try {
        if (modulo === 'clientes') await api(`/clientes/${id}/status`, 'PATCH', { ativo: Boolean(ativo) });
        else {
            const registro = await api(rotasDetalhe[modulo] + id);
            const dados = modulo === 'fornecedores'
                ? { razao_social: registro.razao_social, nome_fantasia: registro.nome_fantasia, cnpj: registro.cnpj, telefone: registro.telefone, email: registro.email, endereco: registro.endereco, cidade: registro.cidade, uf: registro.uf, ativo: Boolean(ativo) }
                : { codigo: registro.codigo, descricao: registro.descricao, parcelas: registro.parcelas, prazo_dias: registro.prazo_dias, ativo: Boolean(ativo) };
            await api(rotasDetalhe[modulo] + id, 'PUT', dados);
        }
        await atualizarTudo(); mensagem(`Status atualizado para ${ativo ? 'ativo' : 'inativo'}.`);
    } catch (erro) { mensagem(erro.message, true); }
}

async function editarPedido(id) {
    try {
        const pedido = await api(`/pedidos/${id}`);
        const formulario = $('form-pedido');
        for (const chave of ['cliente_id', 'filial_id', 'vendedor_id', 'plano_pagamento_id', 'forma_pagamento', 'previsao_entrega', 'observacoes']) {
            formulario.elements.namedItem(chave).value = pedido[chave] || '';
        }
        formulario.elements.namedItem('id').value = pedido.id;
        $('itens-pedido').replaceChildren();
        for (const item of pedido.itens) await adicionarItemPedido(item);
        $('salvar-pedido').textContent = 'Salvar alterações';
        formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
        mensagem(`Editando pedido ${id} (${pedido.status}). O servidor recalculará totais e reservas.`);
    } catch (erro) { mensagem(erro.message, true); }
}

function limparFormulario(formulario, botaoId, rotulo) {
    formulario.addEventListener('reset', () => setTimeout(() => {
        $(botaoId).textContent = rotulo;
        if (formulario.id === 'form-pedido') { $('itens-pedido').replaceChildren(); recalcularPedido(); }
    }, 0));
}

async function tratarAcaoTabela(evento) {
    const alvo = evento.target.closest('button');
    if (!alvo) return;
    if (alvo.dataset.detalheModulo) {
        const [modulo, id] = alvo.dataset.detalheModulo.split(':'); return abrirDetalhe(modulo, id);
    }
    if (alvo.dataset.editarModulo) {
        const [modulo, id] = alvo.dataset.editarModulo.split(':'); return editarCadastro(modulo, id);
    }
    if (alvo.dataset.excluirModulo) {
        const [modulo, id] = alvo.dataset.excluirModulo.split(':'); return excluirCadastro(modulo, id);
    }
    if (alvo.dataset.statusModulo) {
        const [modulo, id, ativo] = alvo.dataset.statusModulo.split(':'); return alterarStatusCadastro(modulo, id, ativo === '1');
    }
    if (alvo.dataset.cancelarCarga) {
        if (!confirm('Cancelar a carga? Os pedidos voltarão ao status liberado.')) return;
        try { await api(`/cargas/${alvo.dataset.cancelarCarga}/cancelar`, 'POST', {}); await atualizarTudo(); mensagem('Carga cancelada.'); }
        catch (erro) { mensagem(erro.message, true); }
        return;
    }
    for (const [chave, modulo] of [['detalheRecebimento', 'recebimentos'], ['detalheCarga', 'cargas'], ['detalheFaturamento', 'faturamentos']]) {
        if (alvo.dataset[chave]) return abrirDetalhe(modulo, alvo.dataset[chave]);
    }
}

// Volta o formulário para o modo de cadastro
function modoCadastro() {
    $('produto-id').value = '';
    $('estoque').disabled = false;
    $('salvar-produto').textContent = 'Salvar produto';
}

// Lê o formulario de produto, valida e envia POST ou PUT
async function salvarProduto(evento) {
    evento.preventDefault();
    const id = $('produto-id').value;
    const nome = $('nome').value.trim();
    const categoria = $('categoria').value;
    const preco = $('preco').value;
    const estoque = $('estoque').value;
    const estoqueMinimo = $('estoque-minimo').value;

    if (!nome || !categoria || preco === '' || estoqueMinimo === '' || (!id && estoque === '')) {
        mensagem('Preencha todos os campos obrigatórios.', true);
        return;
    }

    const dados = {
        nome: nome,
        categoria_id: Number(categoria),
        preco_centavos: Math.round(Number(preco) * 100),
        estoque_minimo: Number(estoqueMinimo),
        codigo_barras: $('codigo-barras').value.trim() || null,
        fornecedor_id: $('produto-fornecedor').value ? Number($('produto-fornecedor').value) : null,
        unidade: $('unidade').value,
        custo_centavos: centavos($('custo').value),
        ativo: $('produto-ativo').value === 'true'
    };
    if (!id) dados.estoque = Number(estoque);

    // Desabilita o botão durante o envio 
    const botao = $('salvar-produto');
    botao.disabled = true;
    try {
        if (id) await api('/produtos/' + id, 'PUT', dados);
        else await api('/produtos', 'POST', dados);
        $('form-produto').reset();
        modoCadastro();
        await atualizarTudo();
        mensagem('Produto salvo com sucesso.');
    } catch (erro) {
        mensagem(erro.message, true);
    } finally {
        botao.disabled = false;
    }
}

// Busca o produto pelo ID, preenche o formulário e abre o painel para edição
async function editarProduto(id) {
    try {
        const produto = await api('/produtos/' + id);
        $('produto-id').value = produto.id;
        $('nome').value = produto.nome;
        $('categoria').value = produto.categoria_id;
        $('preco').value = (produto.preco_centavos / 100).toFixed(2);
        $('estoque').value = produto.estoque;
        $('estoque').disabled = true;
        $('estoque-minimo').value = produto.estoque_minimo;
        $('codigo-barras').value = produto.codigo_barras || '';
        $('produto-fornecedor').value = produto.fornecedor_id || '';
        $('unidade').value = produto.unidade;
        $('custo').value = (produto.custo_centavos / 100).toFixed(2);
        $('produto-ativo').value = produto.ativo ? 'true' : 'false';
        $('salvar-produto').textContent = 'Atualizar produto';

        const painel = $('form-produto').closest('details');
        painel.open = true;
        painel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('nome').focus();
        mensagem('');
    } catch (erro) {
        mensagem(erro.message, true);
    }
}

// Pede confirmação de exclusão
async function excluirProduto(id) {
    if (!confirm('Tem certeza de que deseja excluir este produto?')) return;
    try {
        const resultado = await api('/produtos/' + id, 'DELETE');
        if (Number($('produto-id').value) === id) {
            $('form-produto').reset();
            modoCadastro();
        }
        await atualizarTudo();
        mensagem(resultado.mensagem || 'Produto excluído com sucesso.');
    } catch (erro) {
        mensagem(erro.message, true);
    }
}

// Envia uma entrada ou uma venda para o servidor
async function salvarMovimento(evento) {
    evento.preventDefault();
    const produto = $('mov-produto').value;
    const tipo = $('mov-tipo').value;
    const quantidade = $('mov-quantidade').value;

    if (!produto || !tipo || quantidade === '') {
        mensagem('Selecione o produto, o tipo e informe a quantidade.', true);
        return;
    }

    const dados = {
        produto_id: Number(produto),
        tipo: tipo,
        quantidade: Number(quantidade)
    };

    const botao = $('salvar-movimento');
    botao.disabled = true;
    try {
        await api('/movimentacoes', 'POST', dados);
        $('form-movimento').reset();
        await atualizarTudo();
        mensagem(tipo === 'venda' ? 'Venda registrada com sucesso.' : 'Entrada registrada com sucesso.');
    } catch (erro) {
        mensagem(erro.message, true);
    } finally {
        botao.disabled = false;
    }
}

async function salvarAjuste(evento) {
    evento.preventDefault();
    try {
        await api('/estoque/ajustes', 'POST', { produto_id: Number($('ajuste-produto').value), tipo: $('ajuste-tipo').value,
            quantidade: Number($('ajuste-quantidade').value), justificativa: $('ajuste-justificativa').value.trim() });
        evento.currentTarget.reset(); await atualizarTudo(); mensagem('Ajuste de estoque registrado.');
    } catch (erro) { mensagem(erro.message, true); }
}

// Aplica o texto digitado como filtro na lista de produtos
async function buscarProdutos(evento) {
    evento.preventDefault();
    try {
        await carregarProdutos($('busca').value.trim());
        mensagem('');
    } catch (erro) {
        mensagem(erro.message, true);
    }
}

// Inicializa os eventos e carrega os dados do servidor
async function iniciar() {
    $('form-produto').addEventListener('submit', salvarProduto);
    $('form-produto').addEventListener('reset', modoCadastro);
    $('form-movimento').addEventListener('submit', salvarMovimento);
    $('form-ajuste').addEventListener('submit', salvarAjuste);
    $('form-busca').addEventListener('submit', buscarProdutos);
    $('form-cliente').addEventListener('submit', salvarCliente);
    $('form-fornecedor').addEventListener('submit', salvarFornecedor);
    $('form-plano').addEventListener('submit', salvarPlano);
    $('form-pedido').addEventListener('submit', salvarPedido);
    $('form-recebimento').addEventListener('submit', salvarRecebimento);
    $('adicionar-item-recebimento').addEventListener('click', () => adicionarItemRecebimento().catch(erro => mensagem(erro.message, true)));
    $('form-carga').addEventListener('submit', salvarCarga);
    $('filtros-pedidos').addEventListener('submit', async evento => { evento.preventDefault(); await atualizarTudo(); });
    $('filtros-relatorio').addEventListener('submit', async evento => {
        evento.preventDefault();
        try { await carregarResumo(); mensagem('Relatórios atualizados para o período.'); }
        catch (erro) { mensagem(erro.message, true); }
    });
    $('fechar-detalhes').addEventListener('click', () => $('detalhes-registro').close());
    $('sair').addEventListener('click', async () => { try { await api('/auth/logout', 'POST', {}); } finally { location.reload(); } });
    $('perfil-matriz').addEventListener('change', () => carregarMatriz().catch(erro => mensagem(erro.message, true)));
    $('usuario-matriz').addEventListener('change', () => carregarMatriz().catch(erro => mensagem(erro.message, true)));
    $('tipo-matriz').addEventListener('change', () => {
        const perfil = $('tipo-matriz').value === 'perfil';
        $('perfil-matriz').hidden = !perfil; $('usuario-matriz').hidden = perfil;
        carregarMatriz().catch(erro => mensagem(erro.message, true));
    });
    $('salvar-matriz').addEventListener('click', async () => {
        try {
            const permissoes = [...document.querySelectorAll('#matriz-permissoes input[data-permissao]')].map(caixa => ({ permissao_id: Number(caixa.dataset.permissao), permitido: caixa.checked }));
            const alvo = $('tipo-matriz').value;
            const id = alvo === 'perfil' ? $('perfil-matriz').value : $('usuario-matriz').value;
            await api(`/admin/permissoes/${alvo}/${id}`, 'PUT', { permissoes });
            await carregarAdministracao(); mensagem('Permissões atualizadas.');
        } catch (erro) { mensagem(erro.message, true); }
    });
    $('form-usuario-admin').addEventListener('submit', async evento => {
        evento.preventDefault();
        try {
            const dados = Object.fromEntries(new FormData(evento.currentTarget)); dados.perfil_id = Number(dados.perfil_id);
            dados.filiais = [...$('filiais-novo-usuario').selectedOptions].map(item => Number(item.value));
            const criado = await api('/admin/usuarios', 'POST', dados);
            alert(`Conta criada. Senha temporária (troca obrigatória): ${criado.senha_temporaria}`);
            evento.currentTarget.reset(); await carregarAdministracao();
        } catch (erro) { mensagem(erro.message, true); }
    });
    $('form-perfil-admin').addEventListener('submit', async evento => {
        evento.preventDefault();
        try { await api('/admin/perfis', 'POST', Object.fromEntries(new FormData(evento.currentTarget))); evento.currentTarget.reset(); await carregarAdministracao(); }
        catch (erro) { mensagem(erro.message, true); }
    });
    $('filtros-auditoria').addEventListener('submit', async evento => { evento.preventDefault(); await carregarAdministracao(); });
    document.addEventListener('click', tratarAcaoTabela);
    limparFormulario($('form-cliente'), 'salvar-cliente', 'Cadastrar cliente');
    limparFormulario($('form-fornecedor'), 'salvar-fornecedor', 'Cadastrar fornecedor');
    limparFormulario($('form-plano'), 'salvar-plano', 'Cadastrar plano');
    limparFormulario($('form-pedido'), 'salvar-pedido', 'Salvar rascunho');
    $('adicionar-item').addEventListener('click', () => adicionarItemPedido().catch(erro => mensagem(erro.message, true)));
    $('lista-pedidos').addEventListener('click', async evento => {
        const botao = evento.target.closest('button[data-acao-pedido]'); if (!botao) return;
        if (botao.dataset.acaoPedido === 'detalhes') return abrirDetalhe('pedidos', botao.dataset.pedidoId);
        if (botao.dataset.acaoPedido === 'editar') return editarPedido(botao.dataset.pedidoId);
        if (botao.dataset.acaoPedido === 'cancelar' && !confirm('Cancelar este pedido? As reservas serão liberadas.')) return;
        try { await api(`/pedidos/${botao.dataset.pedidoId}/${botao.dataset.acaoPedido}`, 'POST', {}); await atualizarTudo(); mensagem('Pedido atualizado.'); }
        catch (erro) { mensagem(erro.message, true); }
    });
    $('lista-cargas').addEventListener('click', async evento => {
        const botao = evento.target.closest('button[data-acao-carga]'); if (!botao) return;
        if (botao.dataset.acaoCarga === 'detalhes') return abrirDetalhe('cargas', botao.dataset.cargaId);
        try { await api(`/cargas/${botao.dataset.cargaId}/${botao.dataset.acaocarga}`, 'POST', {}); await atualizarTudo(); mensagem('Carga atualizada.'); }
        catch (erro) { mensagem(erro.message, true); }
    });
    $('lista-produtos').addEventListener('click', evento => {
        const botao = evento.target.closest('button[data-acao]');
        if (!botao) return;
        const id = Number(botao.dataset.id);
        if (botao.dataset.acao === 'detalhes') return abrirDetalhe('produtos', id);
        if (botao.dataset.acao === 'editar') editarProduto(id);
        if (botao.dataset.acao === 'excluir') excluirProduto(id);
    });
    try {
        await adicionarItemRecebimento();
        await atualizarTudo();
        $('conexao').textContent = 'API conectada';
    } catch (erro) {
        $('conexao').textContent = 'API indisponível';
        $('conexao').className = 'status offline';
        mensagem(erro.message, true);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    $('mostrar-senha').addEventListener('click', () => {
        const campo = $('form-login').elements.senha;
        campo.type = campo.type === 'password' ? 'text' : 'password';
        $('mostrar-senha').textContent = campo.type === 'password' ? 'Mostrar' : 'Ocultar';
    });
    $('form-login').addEventListener('submit', async evento => {
        evento.preventDefault();
        const botao = $('entrar'); botao.disabled = true; botao.textContent = 'Entrando…'; $('erro-login').hidden = true;
        try {
            const dados = Object.fromEntries(new FormData(evento.currentTarget));
            const resposta = await fetch('/api/auth/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) });
            const resultado = await resposta.json();
            if (!resposta.ok) throw new Error(resultado.erro || 'Não foi possível entrar.');
            evento.currentTarget.reset(); await entrarNaAplicacao({ autenticado: true, ...resultado });
        } catch (erro) { $('erro-login').textContent = erro.message; $('erro-login').hidden = false; }
        finally { botao.disabled = false; botao.textContent = 'Entrar'; }
    });
    $('form-troca-senha').addEventListener('submit', async evento => {
        evento.preventDefault();
        try {
            const dados = Object.fromEntries(new FormData(evento.currentTarget));
            await api('/auth/senha', 'POST', dados);
            $('troca-senha').close(); await validarSessao(); mensagem('Senha alterada.');
        } catch (erro) { mensagem(erro.message, true); }
    });
    validarSessao();
});

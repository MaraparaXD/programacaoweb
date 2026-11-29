// Atalhos para elementos e formatação de valores 
const $ = id => document.getElementById(id);
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// Envia requisições à API e transforma erros HTTP em mensagens legíveis
async function api(rota, metodo = 'GET', dados) {
    const opcoes = { method: metodo };
    if (dados !== undefined) {
        opcoes.headers = { 'Content-Type': 'application/json' };
        opcoes.body = JSON.stringify(dados);
    }
    const resposta = await fetch('/api' + rota, opcoes);
    const resultado = await resposta.json();
    if (!resposta.ok) throw new Error(resultado.erro || 'Erro na operação.');
    return resultado;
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
        celula(linha, produto.estoque);
        const baixo = produto.estoque <= produto.estoque_minimo;
        const status = document.createElement('span');
        status.className = baixo ? 'stock low' : 'stock';
        status.textContent = baixo ? 'Estoque baixo' : 'Disponível';
        linha.insertCell().append(status);
        const acoes = linha.insertCell();
        acoes.className = 'actions';
        for (const nome of ['Editar', 'Excluir']) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.textContent = nome;
            botao.dataset.id = produto.id;
            botao.dataset.acao = nome.toLowerCase();
            botao.className = nome === 'Excluir' ? 'danger' : 'secondary';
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
    const fornecedores = await api('/fornecedores');
    const selectFornecedor = $('produto-fornecedor');
    selectFornecedor.replaceChildren(new Option('Sem fornecedor', ''));
    for (const fornecedor of fornecedores.filter(item => item.ativo)) selectFornecedor.add(new Option(fornecedor.nome_fantasia || fornecedor.razao_social, fornecedor.id));
}

// Atualiza os indicadores calculados pelo banco de dados
async function carregarResumo() {
    const resumo = await api('/relatorio');
    $('total-produtos').textContent = resumo.produtos;
    $('total-unidades').textContent = resumo.unidades;
    $('total-baixo').textContent = resumo.estoque_baixo;
    $('total-vendas').textContent = moeda.format(resumo.vendas_centavos / 100);
    $('total-clientes').textContent = resumo.clientes;
    $('total-fornecedores').textContent = resumo.fornecedores;
    $('total-pendentes').textContent = resumo.pedidos_pendentes;
    $('total-liberados').textContent = resumo.pedidos_liberados;
    $('total-faturados').textContent = resumo.pedidos_faturados;
    $('valor-estoque').textContent = moeda.format(resumo.estoque_valor_centavos / 100);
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
    await Promise.all([carregarProdutos($('busca').value), carregarResumo(), carregarSeletores(), carregarMovimentos(), carregarRotinas()]);
}

// Preenche os cadastros e listas dos módulos comerciais.
async function carregarRotinas() {
    const [clientes, fornecedores, planos, vendedores, filiais, pedidos, recebimentos, cargas, produtos] = await Promise.all([
        api('/clientes'), api('/fornecedores'), api('/planos-pagamento'), api('/vendedores'), api('/filiais'),
        api('/pedidos?sem_carga=1'), api('/recebimentos'), api('/cargas'), api('/produtos')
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
    preencher('pedido-plano', planos.filter(p => p.ativo), p => p.descricao);
    preencher('recebimento-fornecedor', fornecedores.filter(f => f.ativo), f => f.nome_fantasia || f.razao_social);
    preencher('recebimento-produto', produtos.filter(p => p.ativo), p => `${p.id} · ${p.nome}`);
    preencher('carga-pedidos', pedidos.itens.filter(p => p.status === 'liberado'), p => `#${p.id} · ${p.cliente} · ${moeda.format(p.total_centavos / 100)}`);
    const corpoClientes = $('lista-clientes');
    corpoClientes.replaceChildren();
    for (const c of clientes) {
        const l = corpoClientes.insertRow(); celula(l, c.id); celula(l, c.nome); celula(l, c.documento); celula(l, c.cidade || '—');
        celula(l, c.plano_pagamento || '—'); celula(l, c.ativo ? 'Ativo' : 'Inativo');
    }
    const corpoFornecedores = $('lista-fornecedores');
    corpoFornecedores.replaceChildren();
    for (const f of fornecedores) {
        const l = corpoFornecedores.insertRow(); celula(l, f.id); celula(l, f.nome_fantasia || f.razao_social); celula(l, f.cnpj); celula(l, f.cidade || '—'); celula(l, f.ativo ? 'Ativo' : 'Inativo');
    }
    const corpoPlanos = $('lista-planos');
    corpoPlanos.replaceChildren();
    for (const p of planos) {
        const l = corpoPlanos.insertRow(); celula(l, p.codigo); celula(l, p.descricao); celula(l, p.parcelas); celula(l, p.prazo_dias + ' dias'); celula(l, p.ativo ? 'Ativo' : 'Inativo');
    }
    const corpoPedidos = $('lista-pedidos');
    corpoPedidos.replaceChildren();
    for (const p of pedidos.itens) {
        const l = corpoPedidos.insertRow(); celula(l, '#' + p.id); celula(l, p.data_emissao); celula(l, p.cliente); celula(l, p.vendedor);
        celula(l, moeda.format(p.total_centavos / 100)); celula(l, p.status);
        const td = l.insertCell(); td.className = 'actions';
        const acoes = p.status === 'rascunho' ? [['confirmar', 'Confirmar'], ['cancelar', 'Cancelar']]
            : p.status === 'pendente' ? [['liberar', 'Liberar'], ['cancelar', 'Cancelar']]
                : p.status === 'liberado' ? [['faturar', 'Faturar'], ['cancelar', 'Cancelar']] : [];
        for (const [acao, rotulo] of acoes) {
            const b = document.createElement('button'); b.type = 'button'; b.className = acao === 'cancelar' ? 'danger' : 'secondary';
            b.textContent = rotulo; b.dataset.pedidoId = p.id; b.dataset.acaoPedido = acao; td.append(b);
        }
    }
    const corpoRecebimentos = $('lista-recebimentos'); corpoRecebimentos.replaceChildren();
    for (const r of recebimentos) {
        const l = corpoRecebimentos.insertRow(); celula(l, '#' + r.id); celula(l, r.fornecedor); celula(l, r.documento);
        celula(l, r.data_recebimento); celula(l, r.status); celula(l, moeda.format(r.total_centavos / 100));
    }
    const corpoCargas = $('lista-cargas'); corpoCargas.replaceChildren();
    for (const c of cargas) {
        const l = corpoCargas.insertRow(); celula(l, '#' + c.id); celula(l, c.motorista); celula(l, c.destino); celula(l, c.data_prevista); celula(l, c.status); celula(l, c.pedidos.length);
        const td = l.insertCell(); td.className = 'actions';
        const acao = c.status === 'aberta' ? 'separar' : c.status === 'em_separacao' ? 'conferir' : c.status === 'conferida' ? 'faturar' : null;
        if (acao) { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary'; b.textContent = ({ separar: 'Iniciar separação', conferir: 'Conferir', faturar: 'Faturar carga' })[acao]; b.dataset.cargaId = c.id; b.dataset.acaoCarga = acao; td.append(b); }
    }
}

// Cria uma linha de item no pedido com produto, saldo, quantidade e desconto.
async function adicionarItemPedido() {
    const produtos = await api('/produtos');
    const linha = $('itens-pedido').insertRow();
    const produto = document.createElement('select'); produto.required = true;
    produto.add(new Option('Selecione', ''));
    for (const p of produtos.filter(item => item.ativo)) produto.add(new Option(`${p.id} · ${p.nome}`, p.id));
    const disponivel = document.createElement('td'); disponivel.textContent = '—';
    produto.addEventListener('change', () => { const p = produtos.find(item => item.id === Number(produto.value)); disponivel.textContent = p ? p.estoque_disponivel : '—'; });
    linha.insertCell().append(produto); linha.insertCell().replaceWith(disponivel);
    const qtd = document.createElement('input'); qtd.type = 'number'; qtd.min = '1'; qtd.step = '1'; qtd.value = '1'; qtd.required = true;
    linha.insertCell().append(qtd);
    const desconto = document.createElement('input'); desconto.type = 'number'; desconto.min = '0'; desconto.max = '50'; desconto.step = '1'; desconto.value = '0';
    linha.insertCell().append(desconto);
    const remover = document.createElement('button'); remover.type = 'button'; remover.className = 'danger'; remover.textContent = 'Remover';
    remover.addEventListener('click', () => linha.remove()); linha.insertCell().append(remover);
    linha.dataset.item = 'pedido';
}

// Converte valores monetários em reais para centavos inteiros.
function centavos(valor) { return Math.round(Number(valor || 0) * 100); }

async function salvarCliente(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    try {
        await api('/clientes', 'POST', { nome: f.get('nome'), tipo_pessoa: f.get('tipo_pessoa'), documento: f.get('documento'), telefone: f.get('telefone'), email: f.get('email'), cidade: f.get('cidade'), uf: f.get('uf'), limite_credito_centavos: centavos(f.get('limite')), plano_pagamento_id: f.get('plano_pagamento_id') ? Number(f.get('plano_pagamento_id')) : null });
        evento.currentTarget.reset(); await atualizarTudo(); mensagem('Cliente cadastrado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarFornecedor(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    try {
        await api('/fornecedores', 'POST', Object.fromEntries(f)); evento.currentTarget.reset(); await atualizarTudo(); mensagem('Fornecedor cadastrado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarPlano(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    try {
        await api('/planos-pagamento', 'POST', { codigo: f.get('codigo'), descricao: f.get('descricao'), parcelas: Number(f.get('parcelas')), prazo_dias: Number(f.get('prazo_dias')) });
        evento.currentTarget.reset(); await atualizarTudo(); mensagem('Plano de pagamento cadastrado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarPedido(evento) {
    evento.preventDefault();
    const f = new FormData(evento.currentTarget);
    const itens = [...$('itens-pedido').rows].map(l => ({ produto_id: Number(l.cells[0].querySelector('select').value), quantidade: Number(l.cells[2].querySelector('input').value), desconto_percentual: Number(l.cells[3].querySelector('input').value) }));
    try {
        await api('/pedidos', 'POST', { cliente_id: Number(f.get('cliente_id')), filial_id: Number(f.get('filial_id')), vendedor_id: Number(f.get('vendedor_id')), plano_pagamento_id: Number(f.get('plano_pagamento_id')), forma_pagamento: f.get('forma_pagamento'), previsao_entrega: f.get('previsao_entrega') || null, observacoes: f.get('observacoes'), itens });
        evento.currentTarget.reset(); $('itens-pedido').replaceChildren(); await atualizarTudo(); mensagem('Pedido salvo como rascunho.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarRecebimento(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    try {
        await api('/recebimentos', 'POST', { fornecedor_id: Number(f.get('fornecedor_id')), documento: f.get('documento'), observacoes: f.get('observacoes'), confirmar: true,
            itens: [{ produto_id: Number(f.get('produto_id')), quantidade: Number(f.get('quantidade')), custo_unitario_centavos: centavos(f.get('custo')) }] });
        evento.currentTarget.reset(); await atualizarTudo(); mensagem('Recebimento confirmado e estoque atualizado.');
    } catch (erro) { mensagem(erro.message, true); }
}

async function salvarCarga(evento) {
    evento.preventDefault(); const f = new FormData(evento.currentTarget);
    try {
        await api('/cargas', 'POST', { pedido_ids: [...$('carga-pedidos').selectedOptions].filter(o => o.value).map(o => Number(o.value)), motorista: f.get('motorista'), veiculo: f.get('veiculo'), placa: f.get('placa'), destino: f.get('destino'), data_prevista: f.get('data_prevista') || undefined });
        evento.currentTarget.reset(); await atualizarTudo(); mensagem('Carga criada.');
    } catch (erro) { mensagem(erro.message, true); }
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
    $('form-carga').addEventListener('submit', salvarCarga);
    $('adicionar-item').addEventListener('click', () => adicionarItemPedido().catch(erro => mensagem(erro.message, true)));
    $('lista-pedidos').addEventListener('click', async evento => {
        const botao = evento.target.closest('button[data-acaopedido]'); if (!botao) return;
        try { await api(`/pedidos/${botao.dataset.pedidoId}/${botao.dataset.acaopedido}`, 'POST', {}); await atualizarTudo(); mensagem('Pedido atualizado.'); }
        catch (erro) { mensagem(erro.message, true); }
    });
    $('lista-cargas').addEventListener('click', async evento => {
        const botao = evento.target.closest('button[data-acaocarga]'); if (!botao) return;
        try { await api(`/cargas/${botao.dataset.cargaId}/${botao.dataset.acaocarga}`, 'POST', {}); await atualizarTudo(); mensagem('Carga atualizada.'); }
        catch (erro) { mensagem(erro.message, true); }
    });
    $('lista-produtos').addEventListener('click', evento => {
        const botao = evento.target.closest('button[data-acao]');
        if (!botao) return;
        const id = Number(botao.dataset.id);
        if (botao.dataset.acao === 'editar') editarProduto(id);
        if (botao.dataset.acao === 'excluir') excluirProduto(id);
    });
    try {
        await atualizarTudo();
        $('conexao').textContent = 'API conectada';
    } catch (erro) {
        $('conexao').textContent = 'API indisponível';
        $('conexao').className = 'status offline';
        mensagem(erro.message, true);
    }
}

iniciar();

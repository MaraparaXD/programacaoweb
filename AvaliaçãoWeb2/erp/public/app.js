// Atalhos para elementos e formatação de valores monetários.
const $ = id => document.getElementById(id);
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// Envia requisições à API e transforma erros HTTP em mensagens legíveis.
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

// Exibe feedback de sucesso ou de erro na página.
function mensagem(texto, erro = false) {
    const aviso = $('mensagem');
    aviso.textContent = texto;
    aviso.className = erro ? 'erro' : '';
    aviso.hidden = !texto;
}

// Cria uma célula utilizando texto, sem interpretar HTML vindo do banco.
function celula(linha, texto) {
    const td = linha.insertCell();
    td.textContent = texto;
    return td;
}

// Exibe uma mensagem quando não há registros para listar.
function tabelaVazia(tabela, colunas, texto) {
    const td = celula(tabela.insertRow(), texto);
    td.colSpan = colunas;
    td.className = 'empty';
}

// Carrega o catálogo a partir do banco e monta as linhas da tabela.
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

// Preenche um seletor com registros recebidos da API.
function preencherSelect(id, registros) {
    const select = $(id);
    select.replaceChildren(new Option('Selecione', ''));
    for (const registro of registros) select.add(new Option(registro.nome, registro.id));
}

// Atualiza os seletores de categorias e produtos sem dados fixos no HTML.
async function carregarSeletores() {
    preencherSelect('categoria', await api('/categorias'));
    preencherSelect('mov-produto', await api('/produtos'));
}

// Atualiza os indicadores calculados pelo banco de dados.
async function carregarResumo() {
    const resumo = await api('/relatorio');
    $('total-produtos').textContent = resumo.produtos;
    $('total-unidades').textContent = resumo.unidades;
    $('total-baixo').textContent = resumo.estoque_baixo;
    $('total-vendas').textContent = moeda.format(resumo.vendas_centavos / 100);
}

// Renderiza o histórico de movimentações retornado pelo servidor.
async function carregarMovimentos() {
    const movimentos = await api('/movimentacoes');
    const tabela = $('lista-movimentos');
    tabela.replaceChildren();
    if (!movimentos.length) tabelaVazia(tabela, 5, 'Nenhuma movimentação registrada.');
    for (const movimento of movimentos) {
        const linha = tabela.insertRow();
        celula(linha, movimento.produto);
        celula(linha, movimento.tipo === 'venda' ? 'Venda' : 'Entrada');
        celula(linha, movimento.quantidade);
        celula(linha, moeda.format(movimento.preco_centavos / 100));
        celula(linha, movimento.data);
    }
}

// Recarrega os dados após operações, sem atualizar a página manualmente.
async function atualizarTudo() {
    await Promise.all([carregarProdutos($('busca').value), carregarResumo(), carregarSeletores(), carregarMovimentos()]);
}

// Volta o formulário para o modo de cadastro: sem ID, estoque liberado e botão com o texto padrão.
function modoCadastro() {
    $('produto-id').value = '';
    $('estoque').disabled = false;
    $('salvar-produto').textContent = 'Salvar produto';
}

// Lê o formulário de produto, valida e envia POST (produto novo) ou PUT (edição).
async function salvarProduto(evento) {
    evento.preventDefault();
    const id = $('produto-id').value;
    const nome = $('nome').value.trim();
    const categoria = $('categoria').value;
    const preco = $('preco').value;
    const estoque = $('estoque').value;
    const estoqueMinimo = $('estoque-minimo').value;

    // Confere os campos em branco antes de converter, porque Number('') vira 0 e passaria batido.
    // O estoque inicial só é exigido no cadastro, já que na edição o campo fica travado.
    if (!nome || !categoria || preco === '' || estoqueMinimo === '' || (!id && estoque === '')) {
        mensagem('Preencha todos os campos obrigatórios.', true);
        return;
    }

    const dados = {
        nome: nome,
        categoria_id: Number(categoria),
        preco_centavos: Math.round(Number(preco) * 100),
        estoque_minimo: Number(estoqueMinimo)
    };
    // Na edição o saldo só muda por movimentações, então o estoque não vai no PUT.
    if (!id) dados.estoque = Number(estoque);

    // Desabilita o botão durante o envio para evitar cliques duplos.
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

// Busca o produto pelo ID, preenche o formulário e abre o painel para edição.
async function editarProduto(id) {
    try {
        const produto = await api('/produtos/' + id);
        $('produto-id').value = produto.id;
        $('nome').value = produto.nome;
        $('categoria').value = produto.categoria_id;
        $('preco').value = (produto.preco_centavos / 100).toFixed(2);
        // O estoque aparece só para consulta: quem altera o saldo são as movimentações.
        $('estoque').value = produto.estoque;
        $('estoque').disabled = true;
        $('estoque-minimo').value = produto.estoque_minimo;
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

// Pede confirmação e exclui o produto. O servidor recusa (409) se ele já tiver movimentações.
async function excluirProduto(id) {
    if (!confirm('Tem certeza de que deseja excluir este produto?')) return;
    try {
        const resultado = await api('/produtos/' + id, 'DELETE');
        // Se o produto excluído estava aberto para edição, volta para o modo cadastro.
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

// Envia uma entrada ou uma venda para o servidor, que atualiza o estoque junto com o histórico.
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
        // Inclui o caso de venda maior que o saldo, que o servidor devolve como erro 409.
        mensagem(erro.message, true);
    } finally {
        botao.disabled = false;
    }
}

// Aplica o texto digitado como filtro na lista de produtos (o filtro roda no SQL do servidor).
async function buscarProdutos(evento) {
    evento.preventDefault();
    try {
        await carregarProdutos($('busca').value.trim());
        mensagem('');
    } catch (erro) {
        mensagem(erro.message, true);
    }
}

// Inicializa os eventos e carrega os dados do servidor ao abrir a página.
async function iniciar() {
    $('form-produto').addEventListener('submit', salvarProduto);
    $('form-produto').addEventListener('reset', modoCadastro);
    $('form-movimento').addEventListener('submit', salvarMovimento);
    $('form-busca').addEventListener('submit', buscarProdutos);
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

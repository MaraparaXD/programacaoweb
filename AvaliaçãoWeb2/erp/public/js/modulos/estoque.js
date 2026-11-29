import { api, pode } from '../api.js';
import { cabecalho, listagem, campo, formularioDialogo, abrirDialogo, confirmar, detalhar, moeda, data, status, escapar, notificar } from '../componentes.js';

const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const opcoesProdutos = produtos => produtos.map(produto => ({ valor: produto.id, rotulo: `${produto.nome} · disponível: ${produto.estoque_disponivel} ${produto.unidade}` }));

async function registrarMovimento(contexto, ajuste) {
    const opcoes = await api('/opcoes/1122');
    const campos = [
        { nome: 'produto_id', rotulo: 'Produto', tipo: 'select', opcoes: opcoesProdutos(opcoes.produtos), obrigatorio: true, largura: 'full' },
        { nome: 'tipo', rotulo: 'Operação', tipo: 'select', opcoes: ajuste ? [{ valor: 'entrada', rotulo: 'Entrada por ajuste' }, { valor: 'saida', rotulo: 'Saída por ajuste' }] : [{ valor: 'entrada', rotulo: 'Entrada avulsa' }, { valor: 'venda', rotulo: 'Venda avulsa' }], obrigatorio: true },
        { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'number', min: 1, step: 1, obrigatorio: true }
    ];
    if (ajuste) campos.push({ nome: 'justificativa', rotulo: 'Justificativa', obrigatorio: true, maxlength: 200, largura: 'full', ajuda: 'Descreva o motivo com pelo menos 5 caracteres. Quantidades reservadas não podem ser retiradas.' });
    const resultado = await formularioDialogo({
        titulo: ajuste ? 'Ajustar estoque' : 'Registrar movimentação', campos,
        descricao: 'A operação será validada e registrada no histórico de estoque.',
        rotuloSalvar: ajuste ? 'Registrar ajuste' : 'Registrar movimentação',
        salvar: dados => api(ajuste ? '/estoque/ajustes' : '/movimentacoes', 'POST', { ...dados, produto_id: Number(dados.produto_id), quantidade: Number(dados.quantidade) })
    });
    if (resultado) { await contexto.atualizar(); notificar('Estoque atualizado. A movimentação foi registrada.'); }
}

// Mantém cabeçalho, pesquisa e vários itens no mesmo contexto de recebimento.
async function novoRecebimento() {
    const opcoes = await api('/opcoes/1301');
    const produtos = new Map(opcoes.produtos.map(produto => [Number(produto.id), produto]));
    const itens = new Map();
    const dialogo = abrirDialogo({ titulo: 'Novo recebimento', descricao: 'Informe o documento e confira os produtos recebidos.', largo: true });
    const permiteConfirmar = pode(1301, 'confirmar');
    dialogo.querySelector('.dialog-body').innerHTML = `<form>
            <div class="form-grid">
                ${campo({ nome: 'fornecedor_id', rotulo: 'Fornecedor', tipo: 'select', obrigatorio: true, opcoes: opcoes.fornecedores.map(item => ({ valor: item.id, rotulo: item.nome })) })}
                ${campo({ nome: 'documento', rotulo: 'Documento de referência', obrigatorio: true, maxlength: 40 })}
                ${campo({ nome: 'data_recebimento', rotulo: 'Data do recebimento', tipo: 'date', valor: hoje() })}
                ${campo({ nome: 'observacoes', rotulo: 'Observações', maxlength: 500 })}
            </div>
            <section class="form-section" aria-labelledby="produtos-recebimento"><h3 id="produtos-recebimento">Produtos recebidos</h3>
                <div class="toolbar">
                    ${campo({ nome: 'busca_produto', rotulo: 'Pesquisar produto', tipo: 'search', ajuda: 'Nome, código ou código de barras.' })}
                    <button type="button" class="button button-secondary" data-buscar>Pesquisar</button>
                </div>
                <div class="toolbar">
                    ${campo({ nome: 'produto', rotulo: 'Produto encontrado', tipo: 'select', opcoes: opcoes.produtos.map(item => ({ valor: item.id, rotulo: `${item.nome} · ${item.unidade}` })) })}
                    <button type="button" class="button button-secondary" data-adicionar>Adicionar item</button>
                </div>
                <div class="table-region"><table class="data-table"><thead><tr><th scope="col">Produto</th><th scope="col">Quantidade</th><th scope="col">Custo unitário (R$)</th><th scope="col">Ações</th></tr></thead><tbody data-itens></tbody></table></div>
                <p class="field-help" data-vazio>Nenhum item adicionado. Pesquise um produto e selecione Adicionar item.</p>
                <div class="summary-row"><span>Total estimado</span><strong data-total>${moeda(0)}</strong></div>
            </section>
            ${permiteConfirmar ? campo({ nome: 'confirmar', rotulo: 'Confirmar a entrada no estoque ao registrar', tipo: 'checkbox', valor: true }) : '<p class="notice">O recebimento será registrado como pendente. A confirmação exige permissão específica.</p>'}
            <p class="dialog-error notice notice-error" role="alert" tabindex="-1" hidden></p>
        <footer class="dialog-footer"><button type="button" class="button button-secondary" data-cancelar>Cancelar</button><button class="button button-primary" data-salvar>Registrar recebimento</button></footer>
    </form>`;
    const form = dialogo.querySelector('form');
    const erro = dialogo.querySelector('.dialog-error');
    const seletor = form.elements.namedItem('produto');
    const botaoAdicionar = dialogo.querySelector('[data-adicionar]');
    const corpo = dialogo.querySelector('[data-itens]');
    let salvando = false;
    let buscando = false;
    const informarErro = texto => { erro.textContent = texto; erro.hidden = !texto; };
    const atualizarTotal = () => {
        let total = 0;
        for (const item of itens.values()) total += Number(item.quantidade.value || 0) * Math.round(Number(item.custo.value || 0) * 100);
        dialogo.querySelector('[data-total]').textContent = moeda(total);
        dialogo.querySelector('[data-vazio]').hidden = itens.size > 0;
    };
    const buscar = async () => {
        if (buscando || salvando) return;
        buscando = true;
        const botao = dialogo.querySelector('[data-buscar]');
        botao.disabled = true; botao.textContent = 'Pesquisando…';
        informarErro('');
        try {
            const dados = await api('/opcoes/1301?busca=' + encodeURIComponent(form.elements.namedItem('busca_produto').value.trim()));
            seletor.replaceChildren(new Option(dados.produtos.length ? 'Selecione um produto' : 'Nenhum produto encontrado', ''));
            for (const produto of dados.produtos) { produtos.set(Number(produto.id), produto); seletor.add(new Option(`${produto.nome} · ${produto.unidade}`, produto.id)); }
            botaoAdicionar.disabled = !dados.produtos.length;
        } catch (falha) { informarErro(falha.message); }
        finally { buscando = false; botao.disabled = false; botao.textContent = 'Pesquisar'; }
    };
    dialogo.querySelector('[data-buscar]').addEventListener('click', buscar);
    form.elements.namedItem('busca_produto').addEventListener('keydown', evento => { if (evento.key === 'Enter') { evento.preventDefault(); buscar(); } });
    botaoAdicionar.addEventListener('click', () => {
        const produto = produtos.get(Number(seletor.value));
        if (!produto) { informarErro('Selecione um produto antes de adicionar.'); seletor.focus(); return; }
        if (itens.has(produto.id)) { informarErro('Esse produto já está nos itens. Ajuste a quantidade na linha existente.'); itens.get(produto.id).quantidade.focus(); return; }
        if (itens.size >= 100) { informarErro('O recebimento aceita até 100 produtos diferentes.'); return; }
        informarErro('');
        const linha = corpo.insertRow();
        linha.innerHTML = `<td>${escapar(produto.nome)}<small class="field-help">${escapar(produto.unidade)}</small></td><td><input type="number" min="1" max="100000" step="1" value="1" required aria-label="Quantidade de ${escapar(produto.nome)}"></td><td><input type="number" min="0" step="0.01" required aria-label="Custo unitário de ${escapar(produto.nome)}"></td><td><button type="button" class="button button-secondary">Remover</button></td>`;
        const [quantidade, custo] = linha.querySelectorAll('input');
        itens.set(produto.id, { quantidade, custo });
        linha.querySelector('button').addEventListener('click', () => { itens.delete(produto.id); linha.remove(); atualizarTotal(); botaoAdicionar.focus(); });
        quantidade.addEventListener('input', atualizarTotal); custo.addEventListener('input', atualizarTotal);
        atualizarTotal(); custo.focus();
    });
    form.elements.namedItem('fornecedor_id').focus();
    return new Promise(resolve => {
        let resultado = null;
        const fechar = () => { if (!salvando) dialogo.close(); };
        dialogo.querySelector('[data-cancelar]').addEventListener('click', fechar);
        dialogo.addEventListener('cancel', evento => { if (salvando) evento.preventDefault(); });
        dialogo.addEventListener('close', () => { dialogo.remove(); resolve(resultado); }, { once: true });
        form.addEventListener('submit', async evento => {
            evento.preventDefault();
            if (salvando) return;
            informarErro('');
            if (!itens.size) { informarErro('Adicione pelo menos um produto ao recebimento.'); seletor.focus(); return; }
            salvando = true;
            const salvar = dialogo.querySelector('[data-salvar]');
            salvar.disabled = true; salvar.textContent = 'Registrando…';
            dialogo.querySelector('.fechar-dialogo').disabled = true;
            try {
                resultado = await api('/recebimentos', 'POST', {
                    fornecedor_id: Number(form.elements.namedItem('fornecedor_id').value), documento: form.elements.namedItem('documento').value.trim(),
                    data_recebimento: form.elements.namedItem('data_recebimento').value, observacoes: form.elements.namedItem('observacoes').value.trim(),
                    confirmar: permiteConfirmar && form.elements.namedItem('confirmar').checked,
                    itens: [...itens].map(([produto_id, item]) => ({ produto_id, quantidade: Number(item.quantidade.value), custo_unitario_centavos: Math.round(Number(item.custo.value) * 100) }))
                });
                dialogo.close();
            } catch (falha) { informarErro(falha.message); erro.focus(); }
            finally { salvando = false; salvar.disabled = false; salvar.textContent = 'Registrar recebimento'; dialogo.querySelector('.fechar-dialogo').disabled = false; }
        });
    });
}

export async function renderizar(raiz, contexto) {
    raiz.replaceChildren();
    if (Number(contexto.codigo) === 1301) {
        cabecalho(raiz, { titulo: 'Recebimento de mercadorias', codigo: 1301, descricao: 'Registre o documento, confira os itens e confirme a entrada no estoque.' });
        await listagem(raiz, {
            recurso: '/recebimentos', busca: false, novoRotulo: 'Novo recebimento', novoPermitido: pode(1301, 'criar'),
            aoNovo: async () => { const recebido = await novoRecebimento(); if (recebido) { await contexto.atualizar(); notificar(recebido.status === 'confirmado' ? 'Recebimento confirmado. Estoque atualizado.' : 'Recebimento registrado como pendente.'); } },
            colunas: [{ titulo: 'Código', chave: 'id' }, { titulo: 'Fornecedor', chave: 'fornecedor' }, { titulo: 'Documento', chave: 'documento' }, { titulo: 'Data', chave: 'data_recebimento', render: registro => escapar(data(registro.data_recebimento)) }, { titulo: 'Situação', chave: 'status', render: registro => status(registro.status) }, { titulo: 'Total', chave: 'total_centavos', numerico: true, render: registro => escapar(moeda(registro.total_centavos)) }],
            acoes: registro => [
                { rotulo: 'Detalhes', executar: () => detalhar(`/recebimentos/${registro.id}`, `Recebimento ${registro.id}`) },
                { rotulo: 'Confirmar entrada', permitida: () => registro.status === 'pendente' && pode(1301, 'confirmar'), executar: async () => { if (!await confirmar('Confirmar recebimento?', 'Os itens entrarão no estoque. Esta operação não pode ser repetida.', 'Confirmar entrada')) return; await api(`/recebimentos/${registro.id}/confirmar`, 'POST', {}); await contexto.atualizar(); notificar('Entrada de mercadorias confirmada.'); } }
            ]
        });
        return;
    }
    cabecalho(raiz, { titulo: 'Estoque e movimentações', codigo: 1122, descricao: 'Consulte o histórico e registre entradas, vendas avulsas ou ajustes justificados.', acao: pode(1122, 'editar') ? 'Ajustar estoque' : null, aoAcionar: () => registrarMovimento(contexto, true) });
    await listagem(raiz, {
        recurso: '/movimentacoes', busca: false, novoRotulo: 'Registrar movimentação', novoPermitido: pode(1122, 'editar'), aoNovo: () => registrarMovimento(contexto, false),
        filtros: [{ nome: 'produto_id', rotulo: 'Código do produto', tipo: 'number', min: 1 }, { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: [{ valor: '', rotulo: 'Todos' }, { valor: 'entrada', rotulo: 'Entrada avulsa' }, { valor: 'venda', rotulo: 'Venda avulsa' }, { valor: 'ajuste_entrada', rotulo: 'Ajuste de entrada' }, { valor: 'ajuste_saida', rotulo: 'Ajuste de saída' }, { valor: 'recebimento', rotulo: 'Recebimento' }, { valor: 'faturamento', rotulo: 'Faturamento' }] }, { nome: 'inicio', rotulo: 'De', tipo: 'date' }, { nome: 'fim', rotulo: 'Até', tipo: 'date' }],
        colunas: [{ titulo: 'Produto', chave: 'produto' }, { titulo: 'Movimentação', chave: 'tipo', render: registro => status(registro.tipo) }, { titulo: 'Quantidade', chave: 'quantidade', numerico: true }, { titulo: 'Valor unitário', chave: 'preco_centavos', numerico: true, render: registro => escapar(moeda(registro.preco_centavos)) }, { titulo: 'Data', chave: 'data', render: registro => escapar(data(registro.data)) }, { titulo: 'Justificativa', chave: 'justificativa' }]
    });
}

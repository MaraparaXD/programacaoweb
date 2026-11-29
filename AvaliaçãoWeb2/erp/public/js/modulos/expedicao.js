import { api, pode } from '../api.js';
import { cabecalho, listagem, formularioDialogo, confirmar, detalhar, moeda, data, status, escapar, notificar } from '../componentes.js';

async function novaCarga(contexto) {
    const opcoes = await api('/opcoes/901');
    if (!opcoes.pedidos.length) {
        notificar('Nenhum pedido liberado sem carga foi encontrado nas suas filiais.');
        return;
    }
    const resultado = await formularioDialogo({
        titulo: 'Nova carga', descricao: 'Agrupe pedidos liberados. A filial e a disponibilidade serão conferidas pelo servidor.', largo: true,
        campos: [
            { nome: 'motorista', rotulo: 'Motorista', obrigatorio: true, maxlength: 120 },
            { nome: 'veiculo', rotulo: 'Veículo', obrigatorio: true, maxlength: 120 },
            { nome: 'placa', rotulo: 'Placa', obrigatorio: true, maxlength: 10 },
            { nome: 'destino', rotulo: 'Destino', obrigatorio: true, maxlength: 120 },
            { nome: 'data_prevista', rotulo: 'Data prevista', tipo: 'date', obrigatorio: true },
            { nome: 'pedido_ids', rotulo: 'Pedidos disponíveis', tipo: 'grupo-checks', opcoes: opcoes.pedidos.map(pedido => ({ valor: pedido.id, rotulo: `Pedido ${pedido.id} · ${pedido.cliente} · ${moeda(pedido.total_centavos)}` })), ajuda: 'Selecione pelo menos um pedido. São exibidos até 100 pedidos liberados sem carga ativa.' }
        ],
        rotuloSalvar: 'Criar carga',
        salvar: dados => {
            const pedido_ids = dados.pedido_ids.map(Number);
            if (!pedido_ids.length) throw new Error('Selecione pelo menos um pedido para a carga.');
            return api('/cargas', 'POST', { ...dados, pedido_ids });
        }
    });
    if (resultado) { await contexto.atualizar(); notificar('Carga criada. Os pedidos estão prontos para a separação.'); }
}

async function alterarCarga(carga, acao, contexto) {
    const textos = {
        separar: ['Iniciar separação?', 'Os pedidos desta carga passarão para em separação.', 'Iniciar separação'],
        conferir: ['Concluir conferência?', 'Confirme que os produtos e as quantidades desta carga foram conferidos.', 'Concluir conferência'],
        cancelar: ['Cancelar carga?', 'Os pedidos serão desvinculados da carga e voltarão a ficar liberados.', 'Cancelar carga'],
        faturar: ['Faturar carga?', 'O estoque será baixado e os comprovantes internos serão gerados. O faturamento não poderá ser repetido.', 'Faturar carga']
    };
    const [titulo, descricao, rotulo] = textos[acao];
    if (!await confirmar(`${titulo} Carga ${carga.id}`, descricao, rotulo, acao === 'cancelar')) return;
    await api(`/cargas/${carga.id}/${acao}`, 'POST', {});
    await contexto.atualizar();
    notificar(({ separar: 'Separação iniciada.', conferir: 'Conferência concluída.', cancelar: 'Carga cancelada. Pedidos liberados.', faturar: 'Carga faturada. Estoque atualizado.' })[acao]);
}

export async function renderizar(raiz, contexto) {
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Montagem e expedição de cargas', codigo: 901, descricao: 'Agrupe pedidos, acompanhe a separação e conclua a conferência da carga.' });
    await listagem(raiz, {
        recurso: '/cargas', busca: false, novoRotulo: 'Nova carga', novoPermitido: pode(901, 'criar'), aoNovo: () => novaCarga(contexto),
        vazio: 'Nenhuma carga encontrada nesta página. Crie uma carga com pedidos liberados para iniciar a expedição.',
        colunas: [
            { titulo: 'Carga', chave: 'id' }, { titulo: 'Motorista', chave: 'motorista' }, { titulo: 'Destino', chave: 'destino' },
            { titulo: 'Previsão', chave: 'data_prevista', render: registro => escapar(data(registro.data_prevista)) },
            { titulo: 'Pedidos', chave: 'pedidos', numerico: true, render: registro => escapar(registro.pedidos.length) },
            { titulo: 'Situação', chave: 'status', render: registro => status(registro.status) }
        ],
        acoes: carga => [
            { rotulo: 'Detalhes', icone: 'olho', executar: () => detalhar(`/cargas/${carga.id}`, `Carga ${carga.id}`) },
            { rotulo: 'Iniciar separação', permitida: () => carga.status === 'aberta' && pode(901, 'separar'), executar: () => alterarCarga(carga, 'separar', contexto) },
            { rotulo: 'Conferir', permitida: () => carga.status === 'em_separacao' && pode(901, 'conferir'), executar: () => alterarCarga(carga, 'conferir', contexto) },
            { rotulo: 'Faturar carga', permitida: () => carga.status === 'conferida' && pode(1402, 'faturar'), executar: () => alterarCarga(carga, 'faturar', contexto) },
            { rotulo: 'Cancelar carga', classe: 'button-danger', permitida: () => ['aberta', 'em_separacao'].includes(carga.status) && pode(901, 'cancelar'), executar: () => alterarCarga(carga, 'cancelar', contexto) }
        ]
    });
}

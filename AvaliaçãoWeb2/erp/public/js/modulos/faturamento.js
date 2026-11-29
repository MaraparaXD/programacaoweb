import { api, pode } from '../api.js';
import { cabecalho, listagem, tabela, confirmar, detalhar, moeda, data, status, escapar, notificar } from '../componentes.js';

async function faturar(registro, tipo, contexto) {
    const carga = tipo === 'cargas';
    if (!await confirmar(carga ? `Faturar carga ${registro.id}?` : `Faturar pedido ${registro.id}?`, 'O estoque será baixado e um comprovante comercial interno será gerado. Esta operação não pode ser repetida.', carga ? 'Faturar carga' : 'Faturar pedido')) return;
    const resultado = await api(`/${tipo}/${registro.id}/faturar`, 'POST', {});
    await contexto.atualizar();
    notificar(carga ? 'Carga faturada. Os comprovantes foram gerados.' : `Pedido faturado. Comprovante ${resultado.comprovante}.`);
}

function aviso(raiz, texto) {
    const p = document.createElement('p'); p.className = 'notice'; p.textContent = texto; raiz.append(p);
}

// A API de cargas fornece uma lista; a fila conferida é paginada nesse resultado autorizado.
function filaDeCargas(raiz, cargas, contexto) {
    const area = document.createElement('div');
    const rodape = document.createElement('div'); rodape.className = 'pagination';
    raiz.append(area, rodape);
    let pagina = 1;
    const tamanho = 20;
    const desenhar = () => {
        tabela(area, {
            registros: cargas.slice((pagina - 1) * tamanho, pagina * tamanho), vazio: 'Nenhuma carga conferida disponível. Conclua a conferência na rotina 901 antes de faturar.',
            colunas: [{ titulo: 'Carga', chave: 'id' }, { titulo: 'Motorista', chave: 'motorista' }, { titulo: 'Destino', chave: 'destino' }, { titulo: 'Previsão', chave: 'data_prevista', render: registro => escapar(data(registro.data_prevista)) }, { titulo: 'Pedidos', chave: 'pedidos', numerico: true, render: registro => escapar(registro.pedidos.length) }, { titulo: 'Situação', chave: 'status', render: registro => status(registro.status) }],
            acoes: [
                { rotulo: 'Detalhes', icone: 'olho', executar: registro => detalhar(`/cargas/${registro.id}`, `Carga ${registro.id}`) },
                { rotulo: 'Faturar carga', permitida: () => pode(1402, 'faturar'), executar: registro => faturar(registro, 'cargas', contexto) }
            ]
        });
        rodape.replaceChildren();
        const contador = document.createElement('span'); contador.textContent = `${cargas.length} cargas conferidas · Página ${pagina}`;
        const botoes = document.createElement('div');
        for (const [rotulo, delta, desabilitado] of [['Anterior', -1, pagina === 1], ['Próxima', 1, pagina * tamanho >= cargas.length]]) {
            const botao = document.createElement('button'); botao.type = 'button'; botao.className = 'button button-secondary'; botao.textContent = rotulo; botao.disabled = desabilitado;
            botao.addEventListener('click', () => { pagina += delta; desenhar(); }); botoes.append(botao);
        }
        rodape.append(contador, botoes);
    };
    desenhar();
}

export async function renderizar(raiz, contexto) {
    raiz.replaceChildren();
    const porPedido = Number(contexto.codigo) === 1406;
    cabecalho(raiz, { titulo: porPedido ? 'Faturamento por pedido' : 'Faturamento de cargas', codigo: porPedido ? 1406 : 1402, descricao: 'Emita comprovantes comerciais internos. Estes documentos não possuem valor fiscal.' });
    if (porPedido) {
        if (!pode(316, 'consultar')) {
            aviso(raiz, 'A consulta de pedidos é necessária para selecionar um pedido nesta rotina. Solicite o acesso ao administrador.');
            return;
        }
        await listagem(raiz, {
            recurso: '/pedidos', busca: false,
            carregar: parametros => {
                const consulta = new URLSearchParams(parametros); consulta.set('status', 'liberado'); consulta.set('sem_carga', '1');
                return api('/pedidos?' + consulta);
            },
            vazio: 'Nenhum pedido liberado sem carga ativa foi encontrado nesta página.',
            colunas: [{ titulo: 'Pedido', chave: 'id' }, { titulo: 'Cliente', chave: 'cliente' }, { titulo: 'Emissão', chave: 'data_emissao', render: registro => escapar(data(registro.data_emissao)) }, { titulo: 'Vendedor', chave: 'vendedor' }, { titulo: 'Total', chave: 'total_centavos', numerico: true, render: registro => escapar(moeda(registro.total_centavos)) }, { titulo: 'Situação', chave: 'status', render: registro => status(registro.status) }],
            acoes: [{ rotulo: 'Detalhes', icone: 'olho', executar: registro => detalhar(`/pedidos/${registro.id}`, `Pedido ${registro.id}`) }, { rotulo: 'Faturar pedido', permitida: () => pode(1406, 'faturar'), executar: registro => faturar(registro, 'pedidos', contexto) }]
        });
        return;
    }
    const fila = document.createElement('section'); fila.className = 'work-panel'; fila.innerHTML = '<h2>Cargas prontas para faturamento</h2>'; raiz.append(fila);
    if (pode(901, 'consultar')) {
        const cargas = await api('/cargas');
        filaDeCargas(fila, cargas.filter(carga => carga.status === 'conferida'), contexto);
    } else aviso(fila, 'A consulta da rotina 901 é necessária para selecionar cargas. Os comprovantes já emitidos continuam disponíveis abaixo.');
    const historico = document.createElement('section'); historico.className = 'work-panel'; historico.innerHTML = '<h2>Comprovantes emitidos</h2>'; raiz.append(historico);
    await listagem(historico, {
        recurso: '/faturamentos', busca: false, vazio: 'Nenhum comprovante encontrado nesta página. Fature uma carga ou um pedido elegível para gerar o comprovante.',
        colunas: [{ titulo: 'Comprovante', chave: 'comprovante' }, { titulo: 'Pedido', chave: 'pedido_id' }, { titulo: 'Cliente', chave: 'cliente' }, { titulo: 'Emissão', chave: 'data_faturamento', render: registro => escapar(data(registro.data_faturamento)) }, { titulo: 'Valor', chave: 'valor_centavos', numerico: true, render: registro => escapar(moeda(registro.valor_centavos)) }],
        acoes: [{ rotulo: 'Detalhes', icone: 'olho', executar: registro => detalhar(`/faturamentos/${registro.id}`, `Comprovante ${registro.comprovante}`) }]
    });
}

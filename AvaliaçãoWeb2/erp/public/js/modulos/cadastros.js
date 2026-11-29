import { api, pode } from '../api.js';
import { cabecalho, listagem, formularioDialogo, detalhar, confirmar, moeda, status, escapar, notificar } from '../componentes.js';

const unidades = ['UN', 'CX', 'PCT', 'FD', 'KG', 'LT', 'M', 'RL'].map(valor => ({ valor, rotulo: valor }));
const simNao = [{ valor: '1', rotulo: 'Ativos' }, { valor: '0', rotulo: 'Inativos' }];
const paraCentavos = valor => Math.round(Number(String(valor || 0).replace(',', '.')) * 100);
const paraReais = valor => valor == null ? '' : (Number(valor) / 100).toFixed(2);
const opcionais = lista => lista.map(item => ({ valor: item.id, rotulo: item.nome || item.descricao }));

const configuracoes = {
    302: { titulo: 'Clientes', singular: 'cliente', recurso: '/clientes', descricao: 'Consulte dados comerciais, limite, plano e histórico de pedidos.',
        ordens: [['nome','Nome'],['codigo','Código'],['cidade','Cidade'],['limite','Limite de crédito']],
        colunas: [{ titulo:'Código',chave:'id' },{ titulo:'Cliente',chave:'nome' },{ titulo:'Documento',chave:'documento' },{ titulo:'Cidade',render:r=>escapar([r.cidade,r.uf].filter(Boolean).join('/')) },{ titulo:'Limite',numerico:true,render:r=>escapar(moeda(r.limite_credito_centavos)) },{ titulo:'Situação',render:r=>status(r.ativo) }],
        async campos(atual={}) { const o=await api('/opcoes/302'); return [
            {nome:'nome',rotulo:'Nome ou razão social',obrigatorio:true,maxlength:120,largura:'full'}, {nome:'nome_fantasia',rotulo:'Nome fantasia',maxlength:120},
            {nome:'tipo_pessoa',rotulo:'Tipo de pessoa',tipo:'select',obrigatorio:true,opcoes:[{valor:'F',rotulo:'Pessoa física'},{valor:'J',rotulo:'Pessoa jurídica'}]}, {nome:'documento',rotulo:'CPF ou CNPJ',obrigatorio:true,maxlength:14,inputmode:'numeric'},
            {nome:'telefone',rotulo:'Telefone',maxlength:20}, {nome:'email',rotulo:'E-mail',tipo:'email',maxlength:120},
            {nome:'endereco',rotulo:'Endereço',maxlength:150,largura:'full'}, {nome:'numero',rotulo:'Número',maxlength:10}, {nome:'bairro',rotulo:'Bairro',maxlength:80},
            {nome:'cidade',rotulo:'Cidade',maxlength:80}, {nome:'uf',rotulo:'UF',maxlength:2}, {nome:'cep',rotulo:'CEP',maxlength:8,inputmode:'numeric'},
            {nome:'limite_reais',rotulo:'Limite de crédito (R$)',tipo:'number',min:0,step:'0.01',valor:paraReais(atual.limite_credito_centavos)},
            {nome:'plano_pagamento_id',rotulo:'Plano de pagamento',tipo:'select',opcoes:opcionais(o.planos)}, {nome:'ativo',rotulo:'Cadastro ativo',tipo:'checkbox',valor:atual.ativo ?? true}
        ]; }, preparar:d=>({...d,plano_pagamento_id:d.plano_pagamento_id?Number(d.plano_pagamento_id):null,limite_credito_centavos:paraCentavos(d.limite_reais),ativo:Boolean(d.ativo)}) },
    202: { titulo:'Fornecedores',singular:'fornecedor',recurso:'/fornecedores',descricao:'Mantenha fornecedores e seus vínculos comerciais.',ordens:[['razao_social','Razão social'],['codigo','Código'],['cidade','Cidade']],
        colunas:[{titulo:'Código',chave:'id'},{titulo:'Razão social',chave:'razao_social'},{titulo:'Fantasia',chave:'nome_fantasia'},{titulo:'CNPJ',chave:'cnpj'},{titulo:'Cidade',render:r=>escapar([r.cidade,r.uf].filter(Boolean).join('/'))},{titulo:'Situação',render:r=>status(r.ativo)}],
        campos:async atual=>[{nome:'razao_social',rotulo:'Razão social',obrigatorio:true,maxlength:120,largura:'full'},{nome:'nome_fantasia',rotulo:'Nome fantasia',maxlength:120},{nome:'cnpj',rotulo:'CNPJ',obrigatorio:true,maxlength:14,inputmode:'numeric'},{nome:'telefone',rotulo:'Telefone',maxlength:20},{nome:'email',rotulo:'E-mail',tipo:'email',maxlength:120},{nome:'endereco',rotulo:'Endereço',maxlength:150,largura:'full'},{nome:'cidade',rotulo:'Cidade',maxlength:80},{nome:'uf',rotulo:'UF',maxlength:2},{nome:'ativo',rotulo:'Cadastro ativo',tipo:'checkbox',valor:atual.ativo??true}], preparar:d=>({...d,ativo:Boolean(d.ativo)}) },
    523: { titulo:'Planos de pagamento',singular:'plano',recurso:'/planos-pagamento',descricao:'Configure parcelas e prazos aplicados aos clientes e pedidos.',ordens:[['codigo','Código'],['descricao','Descrição'],['prazo','Prazo']],
        colunas:[{titulo:'Código',chave:'codigo'},{titulo:'Descrição',chave:'descricao'},{titulo:'Parcelas',chave:'parcelas',numerico:true},{titulo:'Prazo (dias)',chave:'prazo_dias',numerico:true},{titulo:'Situação',render:r=>status(r.ativo)}],
        campos:async atual=>[{nome:'codigo',rotulo:'Código',obrigatorio:true,maxlength:10},{nome:'descricao',rotulo:'Descrição',obrigatorio:true,maxlength:60,largura:'full'},{nome:'parcelas',rotulo:'Parcelas',tipo:'number',min:1,max:24,step:1,obrigatorio:true,valor:atual.parcelas||1},{nome:'prazo_dias',rotulo:'Prazo entre parcelas (dias)',tipo:'number',min:0,max:365,step:1,obrigatorio:true,valor:atual.prazo_dias??0},{nome:'ativo',rotulo:'Plano ativo',tipo:'checkbox',valor:atual.ativo??true}], preparar:d=>({...d,parcelas:Number(d.parcelas),prazo_dias:Number(d.prazo_dias),ativo:Boolean(d.ativo)}) },
    203: { titulo:'Produtos',singular:'produto',recurso:'/produtos',descricao:'Consulte preço, disponibilidade e vínculos de estoque.',ordens:[['nome','Nome'],['codigo','Código'],['categoria','Categoria'],['preco','Preço'],['estoque','Estoque'],['disponivel','Disponível']],
        colunas:[{titulo:'Código',chave:'id'},{titulo:'Produto',chave:'nome'},{titulo:'Categoria',chave:'categoria'},{titulo:'Preço',numerico:true,render:r=>escapar(moeda(r.preco_centavos))},{titulo:'Disponível',numerico:true,chave:'estoque_disponivel'},{titulo:'Situação',render:r=>status(r.ativo)}],
        async campos(atual={},novo=false) { const o=await api('/opcoes/203'); const campos=[{nome:'nome',rotulo:'Nome do produto',obrigatorio:true,maxlength:120,largura:'full'},{nome:'categoria_id',rotulo:'Categoria',tipo:'select',obrigatorio:true,opcoes:opcionais(o.categorias)},{nome:'fornecedor_id',rotulo:'Fornecedor',tipo:'select',opcoes:opcionais(o.fornecedores)},{nome:'unidade',rotulo:'Unidade',tipo:'select',opcoes:unidades,obrigatorio:true,valor:atual.unidade||'UN'},{nome:'codigo_barras',rotulo:'Código de barras',maxlength:14,inputmode:'numeric'},{nome:'preco_reais',rotulo:'Preço de venda (R$)',tipo:'number',min:'0.01',step:'0.01',obrigatorio:true,valor:paraReais(atual.preco_centavos)},{nome:'estoque_minimo',rotulo:'Estoque mínimo',tipo:'number',min:0,step:1,obrigatorio:true,valor:atual.estoque_minimo??0}]; if(novo) campos.push({nome:'estoque',rotulo:'Estoque inicial',tipo:'number',min:0,step:1,obrigatorio:true,valor:0}); if(pode(131,'consultar_custos')) campos.push({nome:'custo_reais',rotulo:'Custo unitário (R$)',tipo:'number',min:0,step:'0.01',valor:paraReais(atual.custo_centavos)}); campos.push({nome:'ativo',rotulo:'Produto ativo',tipo:'checkbox',valor:atual.ativo??true}); return campos; },
        preparar:d=>{ const r={...d,categoria_id:Number(d.categoria_id),fornecedor_id:d.fornecedor_id?Number(d.fornecedor_id):null,preco_centavos:paraCentavos(d.preco_reais),estoque_minimo:Number(d.estoque_minimo),ativo:Boolean(d.ativo)}; if(d.estoque!==undefined)r.estoque=Number(d.estoque); if(d.custo_reais!==undefined)r.custo_centavos=paraCentavos(d.custo_reais); return r; },
        filtros:[{nome:'ativos',rotulo:'Situação',tipo:'select',opcoes:simNao},{nome:'estoque_baixo',rotulo:'Estoque',tipo:'select',opcoes:[{valor:'1',rotulo:'Somente estoque baixo'}]}] }
};

async function abrirFormulario(config, codigo, registro, aoSalvar) {
    const novo=!registro; const atual=registro ? await api(`${config.recurso}/${registro.id}`) : {};
    const campos=await config.campos(atual,novo);
    const resultado=await formularioDialogo({titulo:`${novo?'Novo':'Editar'} ${config.singular}`,descricao:'Os campos serão validados antes de gravar.',campos,valores:atual,largo:true,rotuloSalvar:novo?'Cadastrar':'Salvar alterações',salvar:d=>api(novo?config.recurso:`${config.recurso}/${registro.id}`,novo?'POST':'PUT',config.preparar(d))});
    if(resultado){notificar(`${config.singular[0].toUpperCase()+config.singular.slice(1)} ${novo?'cadastrado':'atualizado'} com sucesso.`);await aoSalvar();}
}

export async function renderizar(raiz, contexto) {
    raiz.replaceChildren(); const codigo=Number(contexto.codigo); const config=configuracoes[codigo];
    cabecalho(raiz,{titulo:config.titulo,codigo,descricao:config.descricao});
    let controle;
    const recarregar=()=>controle?.recarregar() || contexto.atualizar();
    controle=await listagem(raiz,{recurso:config.recurso,colunas:config.colunas,ordens:config.ordens.map(([valor,rotulo])=>({valor,rotulo})),filtros:config.filtros||[{nome:'status',rotulo:'Situação',tipo:'select',opcoes:[{valor:'ativo',rotulo:'Ativos'},{valor:'inativo',rotulo:'Inativos'}]}],novoRotulo:`Novo ${config.singular}`,novoPermitido:pode(codigo,'criar'),aoNovo:()=>abrirFormulario(config,codigo,null,recarregar),acoes:registro=>[
        {rotulo:'Detalhes',icone:'olho',executar:()=>detalhar(`${config.recurso}/${registro.id}`,`${config.singular[0].toUpperCase()+config.singular.slice(1)} ${registro.id}`)},
        {rotulo:'Editar',icone:'editar',permitida:()=>pode(codigo,'editar'),executar:()=>abrirFormulario(config,codigo,registro,recarregar)},
        {rotulo:'Excluir',icone:'excluir',classe:'button-danger',permitida:()=>pode(codigo,'excluir'),executar:async()=>{if(!await confirmar(`Excluir ${config.singular}?`,'A exclusão só será concluída se não existirem vínculos comerciais.','Excluir',true))return;await api(`${config.recurso}/${registro.id}`,'DELETE');notificar('Registro excluído com sucesso.');await recarregar();}}
    ]});
}

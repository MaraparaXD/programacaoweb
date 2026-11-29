import { api, pode, sessao } from '../api.js';
import {
    escapar, campo, cabecalho, tabela, formularioDialogo, confirmar,
    mostrarDetalhes, detalhar, mostrarSegredo, notificar, carregando, erroTela, data, status
} from '../componentes.js';

const nomesAcoes = {
    consultar: 'Consultar', criar: 'Cadastrar', editar: 'Editar', excluir: 'Excluir',
    ativar: 'Ativar', desativar: 'Desativar', confirmar: 'Confirmar', liberar: 'Liberar',
    cancelar: 'Cancelar', faturar: 'Faturar', separar: 'Separar', conferir: 'Conferir',
    gerenciar: 'Gerenciar', consultar_custos: 'Consultar custos', consultar_financeiro: 'Consultar valores financeiros'
};

function aviso(raiz, texto) {
    const elemento = document.createElement('p');
    elemento.className = 'notice';
    elemento.setAttribute('role', 'status');
    elemento.textContent = texto;
    raiz.append(elemento);
    return elemento;
}

function parametros(contexto) {
    return contexto.parametros instanceof URLSearchParams ? contexto.parametros : new URLSearchParams(contexto.parametros || '');
}

function atualizar(raiz, contexto) {
    return contexto.atualizar ? contexto.atualizar() : renderizar(raiz, contexto);
}

function opcoesPerfis(perfis, atual) {
    return perfis.filter(perfil => perfil.ativo || Number(perfil.id) === Number(atual))
        .map(perfil => ({ valor: perfil.id, rotulo: `${perfil.nome}${perfil.ativo ? '' : ' (inativo)'}` }));
}

// As APIs administrativas retornam arrays; a paginação e a ordenação não simulam filtros SQL inexistentes.
function listaAdministrativa(raiz, { registros, colunas, acoes, busca = '', aoBuscar, vazio, decrescente = false }) {
    const toolbar = document.createElement('form');
    toolbar.className = 'toolbar';
    toolbar.innerHTML = `${campo({ nome: 'busca', rotulo: 'Pesquisar', tipo: 'search', valor: busca })}
        ${campo({ nome: 'ordem', rotulo: 'Ordenar por', tipo: 'select', opcoes: colunas.filter(coluna => coluna.chave).map(coluna => ({ valor: coluna.chave, rotulo: coluna.titulo })) })}
        ${campo({ nome: 'direcao', rotulo: 'Ordem', tipo: 'select', valor: decrescente ? 'desc' : 'asc', opcoes: [{ valor: 'asc', rotulo: 'Crescente' }, { valor: 'desc', rotulo: 'Decrescente' }] })}
        <button class="button button-secondary" type="submit">Pesquisar</button>`;
    const resultado = document.createElement('div');
    const paginacao = document.createElement('div');
    paginacao.className = 'pagination';
    raiz.append(toolbar, resultado, paginacao);
    let pagina = 1;
    let termo = busca;
    let dados = registros;
    const desenhar = () => {
        const chave = toolbar.elements.ordem.value;
        const filtrados = aoBuscar ? [...dados] : dados.filter(registro => Object.values(registro).some(valor => String(valor ?? '').toLocaleLowerCase('pt-BR').includes(termo.toLocaleLowerCase('pt-BR'))));
        filtrados.sort((a, b) => typeof a[chave] === 'number' && typeof b[chave] === 'number' ? a[chave] - b[chave] : String(a[chave] ?? '').localeCompare(String(b[chave] ?? ''), 'pt-BR', { numeric: true }));
        if (toolbar.elements.direcao.value === 'desc') filtrados.reverse();
        const totalPaginas = Math.max(1, Math.ceil(filtrados.length / 20));
        pagina = Math.min(pagina, totalPaginas);
        resultado.replaceChildren();
        tabela(resultado, { colunas, registros: filtrados.slice((pagina - 1) * 20, pagina * 20), acoes, vazio: vazio || 'Nenhum registro encontrado. Ajuste a pesquisa para tentar novamente.' });
        paginacao.innerHTML = `<span role="status">${filtrados.length} registro(s) · Página ${pagina} de ${totalPaginas}</span>
            <div class="table-actions"><button type="button" class="button button-secondary" data-pagina="anterior" ${pagina === 1 ? 'disabled' : ''}>Anterior</button>
            <button type="button" class="button button-secondary" data-pagina="proxima" ${pagina === totalPaginas ? 'disabled' : ''}>Próxima</button></div>`;
    };
    toolbar.addEventListener('submit', async evento => {
        evento.preventDefault();
        termo = toolbar.elements.busca.value.trim();
        pagina = 1;
        if (aoBuscar) {
            const botao = toolbar.querySelector('button[type="submit"]');
            botao.disabled = true;
            try { dados = await aoBuscar(termo); }
            catch (erro) { notificar(erro.message, 'erro'); }
            finally { botao.disabled = false; }
        }
        desenhar();
    });
    toolbar.elements.ordem.addEventListener('change', () => { pagina = 1; desenhar(); });
    toolbar.elements.direcao.addEventListener('change', () => { pagina = 1; desenhar(); });
    paginacao.addEventListener('click', evento => {
        const botao = evento.target.closest('[data-pagina]');
        if (!botao) return;
        pagina += botao.dataset.pagina === 'anterior' ? -1 : 1;
        desenhar();
    });
    desenhar();
}

async function editarUsuario(raiz, contexto, usuario, perfis) {
    if (!pode(528, 'gerenciar')) return;
    if (!pode(530, 'consultar')) {
        notificar('O cadastro de contas exige consulta aos perfis de acesso. Solicite essa permissão ao administrador.', 'erro');
        return;
    }
    const escopo = pode(131, 'consultar') && pode(131, 'gerenciar')
        ? await api(`/admin/usuarios/${usuario?.id || sessao.usuario.id}/filiais`) : null;
    const resultado = await formularioDialogo({
        titulo: usuario ? `Editar usuário · ${usuario.usuario}` : 'Novo usuário',
        descricao: usuario ? 'Atualize os dados da conta. A troca de perfil ou desativação revoga suas sessões.' : 'Uma senha temporária será gerada pelo servidor. A troca será exigida no primeiro acesso.',
        campos: [
            { nome: 'nome', rotulo: 'Nome completo', obrigatorio: true, maxlength: 120, largura: 'full' },
            { nome: 'usuario', rotulo: 'Nome de usuário', obrigatorio: true, maxlength: 40, ajuda: 'Use de 3 a 40 letras, números, ponto, hífen ou sublinhado.', autocomplete: 'off' },
            { nome: 'email', rotulo: 'E-mail', tipo: 'email', maxlength: 160 },
            { nome: 'setor', rotulo: 'Setor', maxlength: 100 },
            { nome: 'perfil_id', rotulo: 'Perfil de acesso', tipo: 'select', obrigatorio: true, opcoes: opcoesPerfis(perfis, usuario?.perfil_id) },
            ...(escopo ? [{ nome: 'filiais', rotulo: 'Filiais permitidas', tipo: 'grupo-checks', largura: 'full',
                opcoes: escopo.filiais.map(filial => ({ valor: filial.id, rotulo: filial.nome })),
                ajuda: 'Sem seleção, usuários operacionais não acessam pedidos. Administradores sem seleção explícita mantêm visão geral.' }] : []),
            ...(usuario ? [{ nome: 'ativo', rotulo: 'Conta ativa', tipo: 'checkbox' }] : [])
        ],
        valores: { ...(usuario ? { ...usuario, ativo: Boolean(usuario.ativo) } : {}), ...(escopo ? { filiais: usuario ? escopo.ids.map(String) : [] } : {}) },
        largo: true,
        salvar: dados => api(usuario ? `/admin/usuarios/${usuario.id}` : '/admin/usuarios', usuario ? 'PUT' : 'POST', {
            ...dados, perfil_id: Number(dados.perfil_id), ...(usuario ? { ativo: Boolean(dados.ativo) } : {}),
            ...(escopo ? { filiais: (dados.filiais || []).map(Number) } : {})
        })
    });
    if (!resultado) return;
    if (resultado.senha_temporaria) await mostrarSegredo('Senha temporária do novo usuário', resultado.senha_temporaria);
    notificar(usuario ? 'Usuário atualizado.' : 'Usuário cadastrado. Configure suas filiais na rotina 131.');
    await atualizar(raiz, contexto);
}

async function usuarios(raiz, contexto) {
    const consulta = parametros(contexto);
    const busca = consulta.get('busca') || '';
    const perfilId = Number(consulta.get('perfil_id')) || null;
    const [registros, perfis] = await Promise.all([
        api('/admin/usuarios' + (busca ? `?busca=${encodeURIComponent(busca)}` : '')),
        pode(530, 'consultar') ? api('/admin/perfis') : []
    ]);
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Usuários', descricao: 'Contas de acesso, perfis e sessões do ERP.', codigo: 528,
        acao: pode(528, 'gerenciar') && pode(530, 'consultar') ? 'Novo usuário' : undefined,
        aoAcionar: () => editarUsuario(raiz, contexto, null, perfis) });
    if (!pode(530, 'consultar') && pode(528, 'gerenciar')) aviso(raiz, 'Sua conta pode gerenciar usuários, mas não pode consultar perfis. O cadastro e a edição dependem dessa consulta.');
    if (perfilId) {
        const nota = aviso(raiz, `Exibindo somente usuários vinculados ao perfil ${perfilId}.`);
        const limpar = document.createElement('button');
        limpar.type = 'button'; limpar.className = 'button button-secondary'; limpar.textContent = 'Ver todos os usuários';
        limpar.addEventListener('click', () => contexto.navegar('/seguranca/528'));
        nota.append(' ', limpar);
    }
    const filtrarPerfil = itens => perfilId ? itens.filter(item => Number(item.perfil_id) === perfilId) : itens;
    listaAdministrativa(raiz, {
        registros: filtrarPerfil(registros), busca,
        aoBuscar: async termo => filtrarPerfil(await api('/admin/usuarios' + (termo ? `?busca=${encodeURIComponent(termo)}` : ''))),
        colunas: [
            { titulo: 'Código', chave: 'id', numerico: true }, { titulo: 'Nome', chave: 'nome' },
            { titulo: 'Usuário', chave: 'usuario' }, { titulo: 'Perfil', chave: 'perfil' },
            { titulo: 'Status', chave: 'ativo', render: item => status(item.ativo ? 'ativo' : 'inativo') },
            { titulo: 'Último acesso', chave: 'ultimo_acesso', render: item => escapar(item.ultimo_acesso ? data(item.ultimo_acesso) : 'Ainda não acessou') }
        ],
        acoes: [
            { rotulo: 'Detalhes', icone: 'eye', executar: item => mostrarDetalhes(`Usuário · ${item.usuario}`, item) },
            { rotulo: 'Editar', icone: 'edit', permitida: () => pode(528, 'gerenciar') && pode(530, 'consultar'), executar: item => editarUsuario(raiz, contexto, item, perfis) },
            { rotulo: 'Permissões efetivas', icone: 'shield', permitida: () => pode(530, 'consultar'), executar: item => detalhar(`/admin/usuarios/${item.id}/permissoes`, `Permissões efetivas · ${item.usuario}`) },
            { rotulo: 'Filiais', icone: 'building', permitida: () => pode(131, 'consultar'), executar: item => contexto.navegar(`/seguranca/131?usuario_id=${item.id}`) },
            { rotulo: 'Ativar / desativar', icone: 'power', permitida: () => pode(528, 'gerenciar'), executar: async item => {
                const acao = item.ativo ? 'Desativar' : 'Ativar';
                if (!await confirmar(`${acao} usuário?`, `${item.nome} (${item.usuario}). ${item.ativo ? 'As sessões abertas serão revogadas.' : 'A conta poderá autenticar novamente.'}`, acao, Boolean(item.ativo))) return;
                await api(`/admin/usuarios/${item.id}`, 'PUT', { ...item, ativo: !item.ativo });
                notificar('Status do usuário atualizado.'); await atualizar(raiz, contexto);
            } },
            { rotulo: 'Redefinir senha', icone: 'key', permitida: () => pode(528, 'gerenciar'), executar: async item => {
                if (!await confirmar('Redefinir senha?', `A senha atual de ${item.usuario} será substituída, as sessões serão revogadas e uma troca será exigida no próximo acesso.`, 'Redefinir senha', true)) return;
                const resultado = await api(`/admin/usuarios/${item.id}/senha`, 'POST', {});
                await mostrarSegredo(`Senha temporária · ${item.usuario}`, resultado.senha_temporaria);
                await atualizar(raiz, contexto);
            } },
            { rotulo: 'Revogar sessões', icone: 'logout', permitida: () => pode(528, 'gerenciar'), executar: async item => {
                if (!await confirmar('Revogar sessões?', `Todos os acessos abertos de ${item.usuario} serão encerrados.`, 'Revogar sessões', true)) return;
                await api(`/admin/usuarios/${item.id}/sessoes`, 'DELETE'); notificar('Sessões revogadas.');
            } }
        ]
    });
}

async function editarPerfil(raiz, contexto, perfil, clonar = false) {
    if (!pode(530, 'gerenciar')) return;
    const resultado = await formularioDialogo({
        titulo: clonar ? `Clonar perfil · ${perfil.nome}` : perfil ? `Editar perfil · ${perfil.nome}` : 'Novo perfil',
        descricao: clonar ? 'A cópia terá permissões independentes. Nenhum usuário, senha ou sessão será copiado.' : 'O perfil define as permissões concedidas aos usuários vinculados.',
        campos: [
            { nome: 'nome', rotulo: 'Nome do perfil', obrigatorio: true, maxlength: 100, largura: 'full' },
            ...(!clonar ? [{ nome: 'descricao', rotulo: 'Descrição', maxlength: 300, largura: 'full' }] : [])
        ],
        valores: clonar ? { nome: `${perfil.nome} — cópia` } : perfil || {},
        salvar: dados => clonar ? api(`/admin/perfis/${perfil.id}/clonar`, 'POST', dados)
            : api(perfil ? `/admin/perfis/${perfil.id}` : '/admin/perfis', perfil ? 'PUT' : 'POST', { ...dados, ...(perfil ? { ativo: Boolean(perfil.ativo) } : {}) })
    });
    if (!resultado) return;
    notificar(clonar ? 'Perfil clonado. Configure suas permissões na rotina 530.' : 'Perfil salvo.');
    await atualizar(raiz, contexto);
}

async function perfis(raiz, contexto) {
    const registros = await api('/admin/perfis');
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Perfis de acesso', descricao: 'Organize as funções da equipe e mantenha permissões independentes por perfil.', codigo: 530,
        acao: pode(530, 'gerenciar') ? 'Novo perfil' : undefined, aoAcionar: () => editarPerfil(raiz, contexto) });
    listaAdministrativa(raiz, { registros,
        colunas: [
            { titulo: 'Código', chave: 'id', numerico: true }, { titulo: 'Perfil', chave: 'nome' },
            { titulo: 'Descrição', chave: 'descricao' }, { titulo: 'Usuários', chave: 'usuarios', numerico: true },
            { titulo: 'Status', chave: 'ativo', render: item => status(item.ativo ? 'ativo' : 'inativo') },
            { titulo: 'Atualização', chave: 'atualizado_em', render: item => escapar(data(item.atualizado_em)) }
        ],
        acoes: [
            { rotulo: 'Detalhes', icone: 'eye', executar: item => mostrarDetalhes(`Perfil · ${item.nome}`, item) },
            { rotulo: 'Permissões', icone: 'shield', executar: item => contexto.navegar(`/seguranca/530?tipo=perfil&alvo_id=${item.id}`) },
            { rotulo: 'Usuários vinculados', icone: 'users', permitida: () => pode(528, 'consultar'), executar: item => contexto.navegar(`/seguranca/528?perfil_id=${item.id}`) },
            { rotulo: 'Editar', icone: 'edit', permitida: () => pode(530, 'gerenciar'), executar: item => editarPerfil(raiz, contexto, item) },
            { rotulo: 'Clonar', icone: 'copy', permitida: () => pode(530, 'gerenciar'), executar: item => editarPerfil(raiz, contexto, item, true) },
            { rotulo: 'Ativar / desativar', icone: 'power', permitida: item => pode(530, 'gerenciar') && item.codigo !== 'administrador', executar: async item => {
                const acao = item.ativo ? 'Desativar' : 'Ativar';
                if (!await confirmar(`${acao} perfil?`, `${item.nome}. ${item.ativo ? 'Os usuários vinculados terão suas sessões revogadas e não poderão acessar com este perfil.' : 'O perfil voltará a conceder as permissões configuradas.'}`, acao, Boolean(item.ativo))) return;
                await api(`/admin/perfis/${item.id}`, 'PUT', { ...item, ativo: !item.ativo });
                notificar('Status do perfil atualizado.'); await atualizar(raiz, contexto);
            } },
            { rotulo: 'Excluir', icone: 'trash', classe: 'button-danger', permitida: item => pode(530, 'gerenciar') && !item.sistema && Number(item.usuarios) === 0, executar: async item => {
                if (!await confirmar('Excluir perfil personalizado?', `${item.nome} será excluído com sua matriz. O servidor também verificará se existem dependências.`, 'Excluir perfil', true)) return;
                await api(`/admin/perfis/${item.id}`, 'DELETE'); notificar('Perfil excluído.'); await atualizar(raiz, contexto);
            } }
        ]
    });
}

async function catalogo(raiz) {
    const registros = await api('/admin/catalogo');
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Catálogo de rotinas', descricao: 'Rotinas implementadas e ações reconhecidas pelo servidor. A consulta não cria acessos nem endpoints.', codigo: 529 });
    listaAdministrativa(raiz, { registros,
        colunas: [
            { titulo: 'Rotina', chave: 'codigo', numerico: true }, { titulo: 'Nome', chave: 'nome' },
            { titulo: 'Módulo', chave: 'modulo' }, { titulo: 'Descrição', chave: 'descricao' },
            { titulo: 'Status', chave: 'ativo', render: item => status(item.ativo ? 'ativo' : 'inativo') }
        ],
        acoes: [{ rotulo: 'Ações disponíveis', icone: 'eye', executar: item => mostrarDetalhes(`Rotina ${item.codigo} · ${item.nome}`, {
            código: item.codigo, nome: item.nome, módulo: item.modulo, descrição: item.descricao,
            ações: String(item.permissoes || '').split(',').map(acao => ({ ação: nomesAcoes[acao.trim()] || acao.trim() }))
        }) }]
    });
}

// Alterações são explícitas: o backend aceita permitir/negar, mas não oferece remoção de exceção individual.
async function permissoes(raiz, contexto) {
    const [listaPerfis, listaUsuarios] = await Promise.all([
        api('/admin/perfis'), pode(528, 'consultar') ? api('/admin/usuarios') : [sessao.usuario]
    ]);
    const consulta = parametros(contexto);
    let tipoAtual = consulta.get('tipo') === 'usuario' ? 'usuario' : 'perfil';
    let alvoAtual = consulta.get('alvo_id') || '';
    let linhas = [];
    let geracao = 0;
    const mudancas = new Map();
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Permissões de acesso', descricao: 'Revise as ações por módulo. A permissão individual explícita prevalece sobre o perfil.', codigo: 530 });
    if (!pode(528, 'consultar')) aviso(raiz, 'A lista de usuários não está autorizada. Você pode consultar perfis e as permissões de sua própria conta.');
    const seletores = document.createElement('form');
    seletores.className = 'toolbar';
    seletores.innerHTML = `${campo({ nome: 'tipo', rotulo: 'Aplicar permissões a', tipo: 'select', opcoes: [{ valor: 'perfil', rotulo: 'Perfil' }, { valor: 'usuario', rotulo: 'Usuário' }], valor: tipoAtual })}
        ${campo({ nome: 'alvo_id', rotulo: 'Perfil ou usuário', tipo: 'select' })}
        ${campo({ nome: 'busca', rotulo: 'Pesquisar rotina ou código', tipo: 'search' })}
        <button type="submit" class="button button-secondary">Filtrar rotinas</button>`;
    const estado = document.createElement('p'); estado.className = 'notice'; estado.setAttribute('role', 'status');
    const grade = document.createElement('div');
    const rodape = document.createElement('div'); rodape.className = 'form-actions';
    const salvar = document.createElement('button'); salvar.type = 'button'; salvar.className = 'button button-primary'; salvar.textContent = 'Salvar alterações';
    const descartar = document.createElement('button'); descartar.type = 'button'; descartar.className = 'button button-secondary'; descartar.textContent = 'Descartar alterações';
    salvar.hidden = !pode(530, 'gerenciar'); descartar.hidden = !pode(530, 'gerenciar');
    rodape.append(salvar, descartar);
    raiz.append(seletores, estado, grade, rodape);
    const itensDoTipo = () => tipoAtual === 'perfil' ? listaPerfis : listaUsuarios.filter(Boolean);
    const protegido = () => {
        const selecionado = itensDoTipo().find(item => String(item.id) === String(alvoAtual));
        if (!selecionado) return true;
        return tipoAtual === 'perfil' ? selecionado.codigo === 'administrador'
            : listaPerfis.some(perfil => perfil.codigo === 'administrador' && (Number(perfil.id) === Number(selecionado.perfil_id) || perfil.nome === selecionado.perfil));
    };
    const resumir = () => {
        salvar.disabled = !pode(530, 'gerenciar') || protegido() || !mudancas.size;
        descartar.disabled = !mudancas.size;
        estado.textContent = protegido() ? 'O perfil administrativo principal e suas contas têm permissões protegidas.'
            : !pode(530, 'gerenciar') ? 'Consulta de permissões. Sua conta não está autorizada a alterar esta matriz.'
                : mudancas.size ? `${mudancas.size} alteração(ões) pendente(s). Revise antes de salvar.`
                    : 'Nenhuma alteração pendente. As caixas mostram o acesso efetivo atual.';
    };
    const desenhar = () => {
        const termo = seletores.elements.busca.value.trim().toLocaleLowerCase('pt-BR');
        const filtradas = linhas.filter(item => `${item.codigo} ${item.rotina} ${item.modulo}`.toLocaleLowerCase('pt-BR').includes(termo));
        const grupos = new Map();
        for (const item of filtradas) {
            if (!grupos.has(item.modulo)) grupos.set(item.modulo, new Map());
            const rotinas = grupos.get(item.modulo);
            if (!rotinas.has(item.codigo)) rotinas.set(item.codigo, { nome: item.rotina, permissoes: [] });
            rotinas.get(item.codigo).permissoes.push(item);
        }
        grade.replaceChildren();
        for (const [modulo, rotinas] of grupos) {
            const secao = document.createElement('section'); secao.className = 'permission-module';
            secao.innerHTML = `<h2>${escapar(modulo)}</h2><div class="table-region"><table class="permission-table data-table"><thead><tr><th scope="col">Rotina</th><th scope="col">Ações permitidas</th></tr></thead><tbody>${[...rotinas].map(([codigo, rotina]) => `<tr><th scope="row">${escapar(codigo)} · ${escapar(rotina.nome)}</th><td><div class="checkbox-group">${rotina.permissoes.map(item => {
                const alterado = mudancas.has(item.permissao_id) ? mudancas.get(item.permissao_id) : Boolean(item.permitido);
                const origem = tipoAtual === 'usuario' ? (item.individual === null || item.individual === undefined ? 'Perfil / padrão' : 'Exceção individual') : 'Perfil';
                return `<label><input type="checkbox" data-permissao="${escapar(item.permissao_id)}" ${alterado ? 'checked' : ''} ${!pode(530, 'gerenciar') || protegido() ? 'disabled' : ''} aria-label="${escapar(`${codigo} ${rotina.nome}: ${nomesAcoes[item.acao] || item.acao}`)}"><span>${escapar(nomesAcoes[item.acao] || item.acao)}${tipoAtual === 'usuario' ? `<small class="field-help">${escapar(origem)}</small>` : ''}</span></label>`;
            }).join('')}</div></td></tr>`).join('')}</tbody></table></div>`;
            grade.append(secao);
        }
        if (!grupos.size) aviso(grade, 'Nenhuma rotina corresponde à pesquisa. Tente outro código ou nome.');
        resumir();
    };
    const preencherAlvos = () => {
        const itens = itensDoTipo();
        const seletor = seletores.elements.alvo_id;
        seletor.replaceChildren();
        for (const item of itens) seletor.add(new Option(tipoAtual === 'perfil' ? item.nome : `${item.nome} · ${item.usuario}`, item.id));
        if (!itens.some(item => String(item.id) === String(alvoAtual))) alvoAtual = String(itens[0]?.id || '');
        seletor.value = alvoAtual;
    };
    const carregar = async () => {
        const atual = ++geracao;
        mudancas.clear();
        if (!alvoAtual) { linhas = []; desenhar(); return; }
        carregando(grade);
        const resposta = await api(tipoAtual === 'perfil' ? `/admin/perfis/${alvoAtual}/permissoes` : `/admin/usuarios/${alvoAtual}/permissoes`);
        if (atual !== geracao || !raiz.isConnected) return;
        linhas = resposta;
        desenhar();
    };
    seletores.addEventListener('submit', evento => { evento.preventDefault(); desenhar(); });
    seletores.addEventListener('change', async evento => {
        if (!['tipo', 'alvo_id'].includes(evento.target.name)) return;
        const tipoAnterior = tipoAtual, alvoAnterior = alvoAtual;
        if (mudancas.size && !await confirmar('Descartar alterações?', 'Existem permissões ainda não salvas. Trocar a seleção irá descartá-las.', 'Descartar alterações', true)) {
            seletores.elements.tipo.value = tipoAnterior; seletores.elements.alvo_id.value = alvoAnterior; return;
        }
        tipoAtual = seletores.elements.tipo.value;
        alvoAtual = evento.target.name === 'tipo' ? '' : seletores.elements.alvo_id.value;
        preencherAlvos();
        try { await carregar(); } catch (erro) { erroTela(grade, erro, carregar); }
    });
    grade.addEventListener('change', evento => {
        const caixa = evento.target.closest('input[data-permissao]');
        if (!caixa || caixa.disabled || !pode(530, 'gerenciar') || protegido()) return;
        const id = Number(caixa.dataset.permissao);
        const original = linhas.find(item => Number(item.permissao_id) === id);
        if (!original) return;
        if (caixa.checked === Boolean(original.permitido)) mudancas.delete(id); else mudancas.set(id, caixa.checked);
        resumir();
    });
    descartar.addEventListener('click', async () => {
        if (await confirmar('Descartar alterações?', 'A matriz voltará aos valores carregados do servidor.', 'Descartar alterações')) { mudancas.clear(); desenhar(); }
    });
    salvar.addEventListener('click', async () => {
        if (salvar.disabled || protegido() || !pode(530, 'gerenciar')) return;
        const concessoes = [...mudancas.values()].filter(Boolean).length;
        const revogacoes = mudancas.size - concessoes;
        const selecionado = itensDoTipo().find(item => String(item.id) === String(alvoAtual));
        const resumo = [...mudancas].slice(0, 8).map(([id, permitido]) => {
            const item = linhas.find(linha => Number(linha.permissao_id) === Number(id));
            return `${item.codigo} · ${nomesAcoes[item.acao] || item.acao}: ${permitido ? 'permitir' : 'negar'}`;
        }).join('; ');
        if (!await confirmar('Confirmar alterações de acesso?', `${selecionado.nome}: ${concessoes} concessão(ões) e ${revogacoes} revogação(ões). ${resumo}${mudancas.size > 8 ? '; outras alterações revisadas na matriz' : ''}. As sessões dos usuários afetados serão encerradas. ${tipoAtual === 'usuario' ? 'As alterações criarão exceções individuais explícitas; esta API não remove exceções para voltar a herdar do perfil.' : ''}`, 'Salvar permissões')) return;
        salvar.disabled = true;
        try {
            const itens = [...mudancas].map(([permissao_id, permitido]) => ({ permissao_id, permitido }));
            linhas = await api(`/admin/permissoes/${tipoAtual}/${alvoAtual}`, 'PUT', { permissoes: itens });
            mudancas.clear(); desenhar(); notificar('Permissões salvas. As sessões afetadas foram revogadas.');
        } catch (erro) { notificar(erro.message, 'erro'); resumir(); }
    });
    preencherAlvos();
    await carregar();
}

async function auditoria(raiz, contexto) {
    const consulta = parametros(contexto);
    const chaves = ['usuario_id', 'operacao', 'resultado', 'inicio', 'fim'];
    const filtros = new URLSearchParams();
    for (const chave of chaves) if (consulta.get(chave)) filtros.set(chave, consulta.get(chave));
    const registros = await api('/admin/auditoria' + (filtros.size ? `?${filtros}` : ''));
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Auditoria de segurança', descricao: 'Histórico de operações administrativas e comerciais. Eventos não podem ser alterados ou excluídos pela interface.' });
    const form = document.createElement('form'); form.className = 'filters';
    form.innerHTML = [
        { nome: 'usuario_id', rotulo: 'Código do usuário', tipo: 'number', min: 1 },
        { nome: 'operacao', rotulo: 'Operação', ajuda: 'Exemplo: login, usuario_alterado ou permissoes_alteradas.' },
        { nome: 'resultado', rotulo: 'Resultado', tipo: 'select', opcoes: [{ valor: '', rotulo: 'Todos' }, { valor: 'sucesso', rotulo: 'Sucesso' }, { valor: 'negado', rotulo: 'Negado' }] },
        { nome: 'inicio', rotulo: 'De', tipo: 'date' }, { nome: 'fim', rotulo: 'Até', tipo: 'date' }
    ].map(item => campo({ ...item, valor: filtros.get(item.nome) || '' })).join('') + '<button type="submit" class="button button-secondary">Aplicar filtros</button>';
    form.addEventListener('submit', evento => {
        evento.preventDefault();
        const dados = new URLSearchParams();
        for (const [chave, valor] of new FormData(form)) if (valor) dados.set(chave, valor);
        contexto.navegar('/seguranca/auditoria' + (dados.size ? `?${dados}` : ''));
    });
    raiz.append(form);
    aviso(raiz, 'A consulta retorna até 500 eventos. Reduza o período para localizar operações mais antigas.');
    const lerJSON = valor => { if (!valor) return null; try { return JSON.parse(valor); } catch { return valor; } };
    listaAdministrativa(raiz, { registros, decrescente: true,
        colunas: [
            { titulo: 'Evento', chave: 'id', numerico: true },
            { titulo: 'Data e hora', chave: 'criado_em', render: item => escapar(data(item.criado_em)) },
            { titulo: 'Usuário', chave: 'usuario', render: item => escapar(item.usuario || 'Sistema / não identificado') },
            { titulo: 'Operação', chave: 'operacao' }, { titulo: 'Entidade', chave: 'entidade' },
            { titulo: 'Resultado', chave: 'resultado', render: item => status(item.resultado) }
        ],
        acoes: [{ rotulo: 'Detalhes do evento', icone: 'eye', executar: item => mostrarDetalhes(`Evento de auditoria · ${item.id}`, {
            evento: item.id, responsável: item.usuario || 'Sistema / não identificado', data: item.criado_em,
            operação: item.operacao, entidade: item.entidade, registro: item.entidade_id,
            origem: item.origem, resultado: item.resultado,
            valores_anteriores: lerJSON(item.anterior_json), valores_posteriores: lerJSON(item.posterior_json)
        }) }]
    });
}

async function acessoDados(raiz, contexto) {
    const usuarios = pode(528, 'consultar') ? await api('/admin/usuarios') : [sessao.usuario].filter(Boolean);
    const consulta = parametros(contexto);
    let selecionado = consulta.get('usuario_id') || String(sessao.usuario?.id || usuarios[0]?.id || '');
    if (!usuarios.some(item => String(item.id) === selecionado)) selecionado = String(usuarios[0]?.id || '');
    raiz.replaceChildren();
    cabecalho(raiz, { titulo: 'Acesso a dados', descricao: 'Defina as filiais permitidas para consulta e operação dos registros comerciais.', codigo: 131 });
    if (!pode(528, 'consultar')) aviso(raiz, 'Sua conta não tem acesso à lista de usuários. A consulta está limitada às suas próprias filiais.');
    aviso(raiz, 'Acesso a preços de custo e relatórios financeiros é configurado na matriz da rotina 530. O estoque físico do ERP é global; não há separação de saldo por filial.');
    const seletor = document.createElement('form'); seletor.className = 'toolbar';
    seletor.innerHTML = campo({ nome: 'usuario_id', rotulo: 'Usuário', tipo: 'select', valor: selecionado, opcoes: usuarios.map(item => ({ valor: item.id, rotulo: `${item.nome} · ${item.usuario}` })) }) + '<button type="submit" class="button button-secondary">Consultar filiais</button>';
    seletor.addEventListener('submit', evento => { evento.preventDefault(); contexto.navegar(`/seguranca/131?usuario_id=${encodeURIComponent(seletor.elements.usuario_id.value)}`); });
    raiz.append(seletor);
    if (!selecionado) { aviso(raiz, 'Nenhum usuário disponível para esta consulta.'); return; }
    const { ids, filiais } = await api(`/admin/usuarios/${selecionado}/filiais`);
    const formulario = document.createElement('form'); formulario.className = 'work-panel';
    formulario.innerHTML = campo({ nome: 'filiais', rotulo: 'Filiais permitidas', tipo: 'grupo-checks', valor: ids.map(String),
        opcoes: filiais.map(filial => ({ valor: filial.id, rotulo: `${filial.nome}${filial.cidade ? ` · ${filial.cidade}` : ''}` })),
        disabled: !pode(131, 'gerenciar'), ajuda: 'Sem seleção, usuários operacionais não acessam pedidos. Administradores sem seleção explícita mantêm visão geral.' })
        + (pode(131, 'gerenciar') ? '<div class="form-actions"><button type="submit" class="button button-primary">Salvar filiais</button></div>' : '');
    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (!pode(131, 'gerenciar')) return;
        const escolhidas = [...formulario.querySelectorAll('input[type="checkbox"]:checked')].map(input => Number(input.value));
        if (!await confirmar('Atualizar acesso às filiais?', `${escolhidas.length} filial(is) selecionada(s). As próximas consultas e operações usarão o novo escopo.`, 'Salvar filiais')) return;
        const botao = formulario.querySelector('button[type="submit"]'); botao.disabled = true;
        try {
            await api(`/admin/usuarios/${selecionado}/filiais`, 'PUT', { filiais: escolhidas });
            notificar('Filiais permitidas atualizadas.');
        } catch (erro) { notificar(erro.message, 'erro'); }
        finally { botao.disabled = false; }
    });
    raiz.append(formulario);
}

export async function renderizar(raiz, contexto = {}) {
    const rota = String(contexto.rota || '');
    const codigo = String(contexto.codigo || rota.split('/').at(-1));
    const tipo = rota.includes('auditoria') ? 'auditoria' : rota.includes('perfis') ? 'perfis' : codigo;
    const configuracao = {
        '528': { rotina: 528, renderizar: usuarios }, '529': { rotina: 529, renderizar: catalogo },
        '530': { rotina: 530, renderizar: permissoes }, '131': { rotina: 131, renderizar: acessoDados },
        perfis: { rotina: 530, renderizar: perfis }, auditoria: { rotina: 528, renderizar: auditoria }
    }[tipo];
    if (!configuracao || !pode(configuracao.rotina, 'consultar')) {
        raiz.innerHTML = '<section class="access-denied"><h1>Acesso não autorizado</h1><p>Sua conta não pode consultar esta rotina. Solicite acesso ao administrador.</p></section>';
        return;
    }
    carregando(raiz);
    try { await configuracao.renderizar(raiz, contexto); }
    catch (erro) { erroTela(raiz, erro, () => renderizar(raiz, contexto)); }
}

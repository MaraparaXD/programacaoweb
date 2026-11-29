import { api, sessao } from './api.js';
import { icone, formularioDialogo, notificar } from './componentes.js';

export function irParaLogin() {
    const retorno = location.hash.startsWith('#/') ? location.hash : '#/dashboard';
    location.replace('/login?retorno=' + encodeURIComponent(retorno));
}

export async function obterSessao() {
    const dados = await api('/auth/session');
    if (!dados.autenticado) return null;
    sessao.usuario = dados.usuario;
    sessao.csrf = dados.csrf;
    return dados.usuario;
}

export async function alterarSenha(obrigatoria = false) {
    const resultado = await formularioDialogo({
        titulo: obrigatoria ? 'Defina sua senha pessoal' : 'Alterar minha senha',
        descricao: obrigatoria ? 'Sua senha é temporária. Altere-a para acessar as rotinas.' : 'Use uma senha de pelo menos 12 caracteres.',
        obrigatorio: obrigatoria,
        campos: [
            { nome: 'senha_atual', rotulo: 'Senha atual', tipo: 'password', obrigatorio: true, autocomplete: 'current-password' },
            { nome: 'senha_nova', rotulo: 'Nova senha', tipo: 'password', obrigatorio: true, minlength: 12, maxlength: 256, autocomplete: 'new-password', ajuda: 'No mínimo 12 caracteres.' }
        ],
        rotuloSalvar: 'Salvar nova senha', salvar: dados => api('/auth/senha', 'POST', dados)
    });
    if (resultado) { await obterSessao(); notificar('Senha alterada.'); }
    return resultado;
}

if (location.pathname === '/login' || location.pathname === '/login.html') {
    const formulario = document.querySelector('#form-login');
    const botao = document.querySelector('#entrar');
    const erro = document.querySelector('#erro-login');
    const alternar = document.querySelector('#mostrar-senha');
    alternar.innerHTML = icone('olho');
    alternar.addEventListener('click', () => {
        const campo = formulario.elements.senha;
        const mostrar = campo.type === 'password'; campo.type = mostrar ? 'text' : 'password';
        alternar.setAttribute('aria-pressed', String(mostrar));
        alternar.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
        alternar.innerHTML = icone(mostrar ? 'olho-fechado' : 'olho');
    });
    const retorno = new URLSearchParams(location.search).get('retorno');
    const destino = retorno?.startsWith('#/') ? '/' + retorno : '/#/dashboard';
    formulario.addEventListener('submit', async evento => {
        evento.preventDefault(); erro.hidden = true; botao.disabled = true;
        botao.textContent = 'Entrando…'; formulario.setAttribute('aria-busy', 'true');
        try {
            await api('/auth/login', 'POST', Object.fromEntries(new FormData(formulario)));
            formulario.reset(); location.replace(destino);
        } catch (falha) {
            erro.textContent = falha.message; erro.hidden = false;
            formulario.elements.senha.value = ''; formulario.elements.senha.focus();
        } finally { botao.disabled = false; botao.textContent = 'Entrar na conta'; formulario.removeAttribute('aria-busy'); }
    });
    obterSessao().then(usuario => { if (usuario) location.replace(destino); }).catch(() => {
        erro.textContent = 'Não foi possível consultar a sessão. Você pode tentar entrar novamente.'; erro.hidden = false;
    });
}

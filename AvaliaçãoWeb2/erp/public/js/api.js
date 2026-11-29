export const sessao = { usuario: null, csrf: '' };

export function pode(rotina, acao = 'consultar') {
    return Boolean(sessao.usuario?.permissoes?.some(item => Number(item.rotina) === Number(rotina) && item.acao === acao));
}

// Centraliza sessão, CSRF e erros HTTP sem persistir tokens no navegador.
export async function api(rota, metodo = 'GET', dados, opcoes = {}) {
    const headers = { Accept: 'application/json', ...opcoes.headers };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(metodo) && sessao.csrf) headers['X-CSRF-Token'] = sessao.csrf;
    if (dados !== undefined) headers['Content-Type'] = 'application/json';
    const resposta = await fetch('/api' + rota, { ...opcoes, method: metodo, credentials: 'same-origin', headers, body: dados === undefined ? undefined : JSON.stringify(dados) });
    let resultado;
    try { resultado = await resposta.json(); }
    catch { throw new Error('O servidor não respondeu como esperado. Tente novamente.'); }
    if (!resposta.ok) {
        if (resposta.status === 401 && !rota.startsWith('/auth/login')) window.dispatchEvent(new Event('sessaoexpirada'));
        const erro = new Error(resultado.erro || 'Não foi possível concluir. Tente novamente.');
        erro.status = resposta.status;
        throw erro;
    }
    return resultado;
}

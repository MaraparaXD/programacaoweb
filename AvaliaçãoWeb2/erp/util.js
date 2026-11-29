// Funções de validação e apoio compartilhadas pelos módulos do ERP.

// Cria um erro que pode ser devolvido ao cliente da API.
function falhar(mensagem, status = 400) {
    const erro = new Error(mensagem);
    erro.status = status;
    throw erro;
}

// Confere se o valor representa um número inteiro dentro do limite.
function inteiro(valor, minimo = 0, maximo = 100000000) {
    return Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo;
}

// Valida um texto obrigatório e devolve o valor sem espaços nas pontas.
function textoObrigatorio(valor, campo, maximo = 120) {
    if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > maximo) {
        falhar(`Informe ${campo} (1 a ${maximo} caracteres).`);
    }
    return valor.trim();
}

// Valida um texto opcional; devolve null quando vazio.
function textoOpcional(valor, campo, maximo = 120) {
    if (valor === undefined || valor === null || valor === '') return null;
    if (typeof valor !== 'string' || valor.trim().length > maximo) {
        falhar(`O campo ${campo} aceita até ${maximo} caracteres.`);
    }
    return valor.trim() || null;
}

// Mantém apenas os dígitos de documentos, telefones e CEP.
function somenteDigitos(valor) {
    return typeof valor === 'string' ? valor.replace(/\D/g, '') : '';
}

// Calcula os dígitos verificadores de CPF e CNPJ (módulo 11).
function cpfValido(cpf) {
    if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
    const digito = tamanho => {
        let soma = 0;
        for (let i = 0; i < tamanho; i++) soma += Number(cpf[i]) * (tamanho + 1 - i);
        const resto = (soma * 10) % 11;
        return resto === 10 ? 0 : resto;
    };
    return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

function cnpjValido(cnpj) {
    if (!/^\d{14}$/.test(cnpj) || /^(\d)\1+$/.test(cnpj)) return false;
    const digito = tamanho => {
        const pesos = tamanho === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
        let soma = 0;
        for (let i = 0; i < tamanho; i++) soma += Number(cnpj[i]) * pesos[i];
        const resto = soma % 11;
        return resto < 2 ? 0 : 11 - resto;
    };
    return digito(12) === Number(cnpj[12]) && digito(13) === Number(cnpj[13]);
}

// Valida e-mail simples e opcional.
function emailOpcional(valor) {
    const email = textoOpcional(valor, 'e-mail', 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) falhar('Informe um e-mail válido.');
    return email;
}

// Siglas válidas de unidades federativas.
const ufs = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB',
    'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

function ufOpcional(valor) {
    const uf = textoOpcional(valor, 'UF', 2);
    if (uf && !ufs.includes(uf.toUpperCase())) falhar('Informe uma UF válida.');
    return uf ? uf.toUpperCase() : null;
}

// Converte o campo de status (true/false) para 1 ou 0, padrão ativo.
function ativo(valor) {
    if (valor === undefined) return 1;
    if (typeof valor !== 'boolean') falhar('Informe o status como verdadeiro ou falso.');
    return valor ? 1 : 0;
}

// Valida uma data no formato AAAA-MM-DD.
function dataValida(valor) {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const data = new Date(valor + 'T00:00:00Z');
    return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

// Data local de hoje no formato AAAA-MM-DD.
function hoje() {
    const agora = new Date();
    agora.setMinutes(agora.getMinutes() - agora.getTimezoneOffset());
    return agora.toISOString().slice(0, 10);
}

// Lê os parâmetros de paginação (?pagina=1&limite=20); sem página, devolve tudo.
function paginacao(parametros) {
    const pagina = Number(parametros.get('pagina') || 0);
    const limite = Number(parametros.get('limite') || 20);
    if (!pagina) return { limite: -1, deslocamento: 0 };
    if (!inteiro(pagina, 1) || !inteiro(limite, 1, 100)) falhar('Paginação inválida.');
    return { limite, deslocamento: (pagina - 1) * limite };
}

// Monta a cláusula ORDER BY a partir de uma lista de colunas permitidas.
function ordenacao(parametros, colunas, padrao) {
    const coluna = colunas[parametros.get('ordem')] || colunas[padrao];
    const direcao = parametros.get('direcao') === 'desc' ? 'DESC' : 'ASC';
    return ` ORDER BY ${coluna} ${direcao}`;
}

// Lê um filtro de período (?inicio=AAAA-MM-DD&fim=AAAA-MM-DD).
function periodo(parametros) {
    const inicio = parametros.get('inicio') || '0000-01-01';
    const fim = parametros.get('fim') || '9999-12-31';
    if ((parametros.get('inicio') && !dataValida(inicio)) || (parametros.get('fim') && !dataValida(fim))) {
        falhar('Período inválido. Use datas no formato AAAA-MM-DD.');
    }
    if (inicio > fim) falhar('A data inicial deve ser anterior à data final.');
    return { inicio, fim };
}

// Executa uma função dentro de uma transação SQL, com rollback em caso de erro.
function transacao(db, funcao) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const resultado = funcao();
        db.exec('COMMIT');
        return resultado;
    } catch (erro) {
        db.exec('ROLLBACK');
        throw erro;
    }
}

module.exports = {
    falhar, inteiro, textoObrigatorio, textoOpcional, somenteDigitos, cpfValido, cnpjValido,
    emailOpcional, ufOpcional, ativo, dataValida, hoje, paginacao, ordenacao, periodo, transacao
};

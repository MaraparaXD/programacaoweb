const { randomBytes, createHash, scryptSync, timingSafeEqual } = require('node:crypto');
const db = require('./banco');
const { falhar } = require('./util');

const ttlConfigurado = Number(process.env.SESSION_TTL_MINUTES || 480);
const TTL = (Number.isFinite(ttlConfigurado) ? Math.min(1440, Math.max(15, ttlConfigurado)) : 480) * 60;
const tentativas = new Map();
const cookieNome = 'erp_sessao';

function hash(valor) { return createHash('sha256').update(valor).digest('hex'); }
function senhaHash(senha, sal) { return scryptSync(senha, sal, 64).toString('hex'); }
function cookie(req, nome) {
    const linha = req.headers.cookie || '';
    const par = linha.split(';').map(item => item.trim()).find(item => item.startsWith(nome + '='));
    return par ? decodeURIComponent(par.slice(nome.length + 1)) : '';
}
function definirCookie(res, nome, valor, httpOnly = true, maxAge = TTL) {
    const seguro = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    const anterior = res.getHeader('Set-Cookie') || [];
    const lista = Array.isArray(anterior) ? anterior : [anterior];
    lista.push(`${nome}=${encodeURIComponent(valor)}; Path=/; SameSite=Strict; Max-Age=${maxAge}${httpOnly ? '; HttpOnly' : ''}${seguro}`);
    res.setHeader('Set-Cookie', lista);
}
function limparCookie(res, nome, httpOnly = true) {
    const seguro = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    const anterior = res.getHeader('Set-Cookie') || [];
    const lista = Array.isArray(anterior) ? anterior : [anterior];
    lista.push(`${nome}=; Path=/; SameSite=Strict; Max-Age=0${httpOnly ? '; HttpOnly' : ''}${seguro}`);
    res.setHeader('Set-Cookie', lista);
}
function auditar(usuarioId, operacao, entidade, entidadeId, req, resultado = 'sucesso', posterior) {
    db.prepare(`INSERT INTO auditoria(usuario_id,operacao,entidade,entidade_id,origem,resultado,posterior_json)
        VALUES(?,?,?,?,?,?,?)`).run(usuarioId || null, operacao, entidade, entidadeId == null ? null : String(entidadeId),
        req?.origem || req?.socket?.remoteAddress || null, resultado, posterior ? JSON.stringify(posterior) : null);
}
function permissao(codigo, acao) {
    return db.prepare(`SELECT pm.id FROM permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
        WHERE r.codigo=? AND pm.acao=? AND r.ativo=1`).get(codigo, acao)?.id;
}

function criarAdministradorInicial() {
    if (db.prepare('SELECT COUNT(*) total FROM usuarios').get().total) return;
    const senha = process.env.ADMIN_PASSWORD;
    if (!senha || senha.length < 12) {
        if (process.env.NODE_ENV === 'production') throw new Error('Configure ADMIN_PASSWORD (mínimo 12 caracteres) antes de inicializar o administrador.');
        return;
    }
    const nomeUsuario = process.env.ADMIN_USERNAME || 'adm';
    const perfil = db.prepare("SELECT id FROM perfis WHERE codigo='administrador'").get();
    const sal = randomBytes(16).toString('hex');
    db.prepare(`INSERT INTO usuarios(nome,usuario,perfil_id,ativo,senha_hash,senha_salt,troca_senha)
        VALUES(?,?,?,1,?,?,0)`).run('Administrador', nomeUsuario, perfil.id, senhaHash(senha, sal), sal);
    db.prepare("UPDATE perfis SET sistema=1 WHERE codigo='administrador'").run();
}

function limite(req, usuario) {
    const origem = req.origem || req.socket.remoteAddress || 'desconhecida';
    const chave = `${origem}:${String(usuario || '').slice(0, 40).toLowerCase()}`;
    const agora = Date.now();
    if (tentativas.size > 10000) for (const [chaveAntiga, estadoAntigo] of tentativas) if (agora - estadoAntigo.inicio > 15 * 60 * 1000) tentativas.delete(chaveAntiga);
    const estado = tentativas.get(chave) || { inicio: agora, total: 0 };
    if (agora - estado.inicio > 15 * 60 * 1000) { estado.inicio = agora; estado.total = 0; }
    estado.total++;
    tentativas.set(chave, estado);
    return estado.total <= 8;
}

function entrar(req, res, nome, senha) {
    const permitido = limite(req, nome);
    const usuario = db.prepare(`SELECT u.*,p.nome perfil,p.ativo perfil_ativo FROM usuarios u
        JOIN perfis p ON p.id=u.perfil_id WHERE u.usuario=? COLLATE NOCASE`).get(String(nome || ''));
    const sal = usuario?.senha_salt || '0'.repeat(32);
    const esperado = usuario?.senha_hash || '0'.repeat(128);
    const entrada = typeof senha === 'string' && senha.length <= 256 ? senha : '';
    const recebido = senhaHash(entrada, sal);
    const ok = timingSafeEqual(Buffer.from(esperado, 'hex'), Buffer.from(recebido, 'hex'));
    if (!permitido || !usuario || !usuario.ativo || !usuario.perfil_ativo || !ok || !senha || senha.length > 256) {
        auditar(usuario?.id, 'login_falhou', 'usuario', usuario?.id, req, 'negado');
        falhar('Usuário ou senha inválidos.', 401);
    }
    db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id=? AND revogada_em IS NULL').run(Date.now(), usuario.id);
    const token = randomBytes(32).toString('base64url');
    const csrf = randomBytes(24).toString('base64url');
    const agora = Date.now();
    db.prepare(`INSERT INTO sessoes(usuario_id,token_hash,csrf_hash,criada_em,atividade_em,expira_em,origem)
        VALUES(?,?,?,?,?,?,?)`).run(usuario.id, hash(token), hash(csrf), agora, agora, agora + TTL * 1000, req.socket.remoteAddress || null);
    db.prepare("UPDATE usuarios SET ultimo_acesso=datetime('now','localtime') WHERE id=?").run(usuario.id);
    auditar(usuario.id, 'login', 'usuario', usuario.id, req);
    definirCookie(res, cookieNome, token, true);
    definirCookie(res, 'erp_csrf', csrf, false);
    return resumo(usuario, csrf);
}

function resumo(usuario, csrf) {
    return { id: usuario.id, nome: usuario.nome, usuario: usuario.usuario, perfil: usuario.perfil,
        troca_senha: Boolean(usuario.troca_senha), csrf,
        permissoes: db.prepare(`SELECT r.codigo rotina,pm.acao FROM permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
            LEFT JOIN perfil_permissoes pp ON pp.permissao_id=pm.id AND pp.perfil_id=?
            LEFT JOIN usuario_permissoes up ON up.permissao_id=pm.id AND up.usuario_id=?
            WHERE r.ativo=1 AND COALESCE(up.permitido,pp.permitido,0)=1`).all(usuario.perfil_id, usuario.id) };
}

function autenticar(req) {
    const token = cookie(req, cookieNome);
    if (!token) return null;
    const agora = Date.now();
    const sessao = db.prepare(`SELECT s.id sessao_id,s.csrf_hash,s.expira_em,u.*,p.nome perfil,p.codigo perfil_codigo,p.ativo perfil_ativo
        FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id JOIN perfis p ON p.id=u.perfil_id
        WHERE s.token_hash=? AND s.revogada_em IS NULL`).get(hash(token));
    if (!sessao || !sessao.ativo || !sessao.perfil_ativo || sessao.expira_em <= agora || agora - db.prepare('SELECT atividade_em FROM sessoes WHERE id=?').get(sessao.sessao_id).atividade_em > TTL * 1000) {
        if (sessao) db.prepare('UPDATE sessoes SET revogada_em=? WHERE id=?').run(agora, sessao.sessao_id);
        return null;
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        const csrf = cookie(req, 'erp_csrf');
        const cabecalho = req.headers['x-csrf-token'] || '';
        if (!csrf || !cabecalho || csrf !== cabecalho || hash(csrf) !== sessao.csrf_hash) falhar('Token de segurança inválido. Atualize a página e tente novamente.', 403);
    }
    db.prepare('UPDATE sessoes SET atividade_em=? WHERE id=?').run(agora, sessao.sessao_id);
    req.usuario = sessao;
    return sessao;
}

function sair(req, res) {
    const sessao = autenticarSemCsrf(req);
    if (sessao) {
        db.prepare('UPDATE sessoes SET revogada_em=? WHERE id=?').run(Date.now(), sessao.sessao_id);
        auditar(sessao.id, 'logout', 'usuario', sessao.id, req);
    }
    limparCookie(res, cookieNome);
    limparCookie(res, 'erp_csrf', false);
}
function autenticarSemCsrf(req) {
    const token = cookie(req, cookieNome);
    if (!token) return null;
    return db.prepare(`SELECT s.id sessao_id,u.id,u.nome FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id
        WHERE s.token_hash=? AND s.revogada_em IS NULL AND s.expira_em>?`).get(hash(token), Date.now());
}

function verificarPermissao(req, contexto) {
    const usuario = req.usuario;
    if (!usuario) return false;
    const codigo = contexto.rotina;
    const acao = contexto.permissao || contexto.acao;
    const id = permissao(codigo, acao);
    if (!id) return false;
    const individual = db.prepare('SELECT permitido FROM usuario_permissoes WHERE usuario_id=? AND permissao_id=?').get(usuario.id, id);
    if (individual) return Boolean(individual.permitido);
    return Boolean(db.prepare('SELECT permitido FROM perfil_permissoes WHERE perfil_id=? AND permissao_id=?').get(usuario.perfil_id, id)?.permitido);
}

function listarUsuarios(busca = '') {
    return db.prepare(`SELECT u.id,u.nome,u.usuario,u.email,u.setor,u.ativo,u.troca_senha,u.ultimo_acesso,u.criado_em,p.nome perfil,p.id perfil_id
        FROM usuarios u JOIN perfis p ON p.id=u.perfil_id WHERE u.nome LIKE ? OR u.usuario LIKE ? ORDER BY u.id`)
        .all(`%${busca}%`, `%${busca}%`);
}
function garantirAdminRestante(id = 0) {
    const n = db.prepare(`SELECT COUNT(*) total FROM usuarios u JOIN perfis p ON p.id=u.perfil_id
        WHERE u.ativo=1 AND p.ativo=1 AND p.codigo='administrador' AND u.id<>?`).get(id).total;
    if (!n) falhar('Não é permitido desativar ou remover o último administrador.', 409);
}
function usuarioSalvar(dados, id, req) {
    const nome = String(dados.nome || '').trim();
    const usuario = String(dados.usuario || '').trim();
    const perfil = Number(dados.perfil_id);
    if (!nome || !/^[\p{L}\p{N}._-]{3,40}$/u.test(usuario) || !Number.isInteger(perfil)) falhar('Informe nome, usuário válido e perfil.');
    if (!db.prepare('SELECT id FROM perfis WHERE id=? AND ativo=1').get(perfil)) falhar('Perfil inválido.', 400);
    if (db.prepare('SELECT id FROM usuarios WHERE usuario=? COLLATE NOCASE AND id<>?').get(usuario, id || 0)) falhar('Esse nome de usuário já está em uso.', 409);
    if (dados.filiais !== undefined && (!Array.isArray(dados.filiais) || dados.filiais.some(filial => !Number.isInteger(Number(filial)) || !db.prepare('SELECT id FROM filiais WHERE id=? AND ativo=1').get(Number(filial))))) {
        falhar('Selecione filiais válidas.');
    }
    if (id) {
        const atual = db.prepare('SELECT * FROM usuarios WHERE id=?').get(id);
        if (!atual) falhar('Usuário não encontrado.', 404);
        const admin = db.prepare("SELECT codigo FROM perfis WHERE id=?").get(atual.perfil_id)?.codigo === 'administrador';
        if (admin && (dados.ativo === false || Number(dados.ativo) === 0 || db.prepare("SELECT codigo FROM perfis WHERE id=?").get(perfil)?.codigo !== 'administrador')) garantirAdminRestante(id);
        db.prepare(`UPDATE usuarios SET nome=?,usuario=?,email=?,setor=?,perfil_id=?,ativo=?,atualizado_em=datetime('now','localtime') WHERE id=?`)
            .run(nome, usuario, dados.email || null, dados.setor || null, perfil, dados.ativo === false || Number(dados.ativo) === 0 ? 0 : 1, id);
        if (dados.ativo === false || Number(dados.ativo) === 0 || atual.perfil_id !== perfil) db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id=? AND revogada_em IS NULL').run(Date.now(), id);
        if (dados.filiais !== undefined) {
            db.prepare('DELETE FROM usuario_filiais WHERE usuario_id=?').run(id);
            const adicionar = db.prepare('INSERT INTO usuario_filiais(usuario_id,filial_id) VALUES(?,?)');
            for (const filial of new Set(dados.filiais.map(Number))) adicionar.run(id, filial);
        }
        auditar(req.usuario.id, 'usuario_alterado', 'usuario', id, req);
        return db.prepare('SELECT id,nome,usuario,email,setor,perfil_id,ativo FROM usuarios WHERE id=?').get(id);
    }
    const senha = randomBytes(18).toString('base64url');
    const sal = randomBytes(16).toString('hex');
    const ins = db.prepare(`INSERT INTO usuarios(nome,usuario,email,setor,perfil_id,ativo,senha_hash,senha_salt,troca_senha)
        VALUES(?,?,?,?,?,?,?,?,1)`).run(nome, usuario, dados.email || null, dados.setor || null, perfil, 1, senhaHash(senha, sal), sal);
    auditar(req.usuario.id, 'usuario_criado', 'usuario', ins.lastInsertRowid, req);
    if (dados.filiais !== undefined) {
        const adicionar = db.prepare('INSERT INTO usuario_filiais(usuario_id,filial_id) VALUES(?,?)');
        for (const filial of new Set(dados.filiais.map(Number))) adicionar.run(ins.lastInsertRowid, filial);
    }
    return { id: Number(ins.lastInsertRowid), nome, usuario, perfil_id: perfil, troca_senha: true, senha_temporaria: senha };
}

function filiaisDoUsuario(id) {
    return db.prepare('SELECT filial_id FROM usuario_filiais WHERE usuario_id=? ORDER BY filial_id').all(id).map(item => item.filial_id);
}

function alterarSenha(usuarioId, senhaAtual, senhaNova, req) {
    if (typeof senhaNova !== 'string' || senhaNova.length < 12 || senhaNova.length > 256) falhar('A nova senha deve ter ao menos 12 caracteres.');
    const usuario = db.prepare('SELECT * FROM usuarios WHERE id=? AND ativo=1').get(usuarioId);
    if (!usuario || !timingSafeEqual(Buffer.from(usuario.senha_hash, 'hex'), Buffer.from(senhaHash(String(senhaAtual || ''), usuario.senha_salt), 'hex'))) {
        falhar('Senha atual inválida.', 400);
    }
    const sal = randomBytes(16).toString('hex');
    db.prepare(`UPDATE usuarios SET senha_hash=?,senha_salt=?,troca_senha=0,atualizado_em=datetime('now','localtime') WHERE id=?`)
        .run(senhaHash(senhaNova, sal), sal, usuarioId);
    auditar(usuarioId, 'senha_alterada', 'usuario', usuarioId, req);
}

function redefinirSenha(id, req) {
    const usuario = db.prepare('SELECT id FROM usuarios WHERE id=?').get(id);
    if (!usuario) falhar('Usuário não encontrado.', 404);
    const senha = randomBytes(18).toString('base64url');
    const sal = randomBytes(16).toString('hex');
    db.prepare('UPDATE usuarios SET senha_hash=?,senha_salt=?,troca_senha=1,atualizado_em=datetime(\'now\',\'localtime\') WHERE id=?')
        .run(senhaHash(senha, sal), sal, id);
    db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id=? AND revogada_em IS NULL').run(Date.now(), id);
    auditar(req.usuario.id, 'senha_redefinida', 'usuario', id, req);
    return { senha_temporaria: senha, troca_senha: true };
}

function recuperarLocal(usuarioNome, senha) {
    if (typeof senha !== 'string' || senha.length < 12 || senha.length > 256) falhar('A senha deve ter ao menos 12 caracteres.');
    const usuario = db.prepare('SELECT id FROM usuarios WHERE usuario=? COLLATE NOCASE').get(usuarioNome);
    if (!usuario) falhar('Usuário não encontrado.', 404);
    const sal = randomBytes(16).toString('hex');
    db.exec('BEGIN IMMEDIATE');
    try {
        db.prepare(`UPDATE usuarios SET senha_hash=?,senha_salt=?,troca_senha=0,atualizado_em=datetime('now','localtime') WHERE id=?`)
            .run(senhaHash(senha, sal), sal, usuario.id);
        db.prepare('UPDATE sessoes SET revogada_em=? WHERE usuario_id=? AND revogada_em IS NULL').run(Date.now(), usuario.id);
        db.prepare(`INSERT INTO auditoria(usuario_id,operacao,entidade,entidade_id,resultado)
            VALUES(NULL,'recuperacao_local','usuario',?,'sucesso')`).run(String(usuario.id));
        db.exec('COMMIT');
    } catch (erro) { db.exec('ROLLBACK'); throw erro; }
}

function perfis() {
    return db.prepare(`SELECT p.*,COUNT(DISTINCT u.id) usuarios FROM perfis p LEFT JOIN usuarios u ON u.perfil_id=p.id
        GROUP BY p.id ORDER BY p.id`).all();
}
function catalogo() {
    return db.prepare(`SELECT r.codigo,r.nome,r.modulo,r.descricao,r.ativo,
        group_concat(pm.acao, ', ') permissoes FROM rotinas r LEFT JOIN permissoes pm ON pm.rotina_id=r.id
        GROUP BY r.id ORDER BY r.codigo`).all();
}
function matriz(alvo, id) {
    const tabela = alvo === 'usuario' ? 'usuario_permissoes' : 'perfil_permissoes';
    const chave = alvo === 'usuario' ? 'usuario_id' : 'perfil_id';
    return db.prepare(`SELECT pm.id permissao_id,r.codigo,r.nome rotina,r.modulo,pm.acao,
        COALESCE(up.permitido,pp.permitido,0) permitido,up.permitido individual
        FROM permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
        LEFT JOIN ${tabela} up ON up.permissao_id=pm.id AND up.${chave}=?
        LEFT JOIN perfil_permissoes pp ON pp.permissao_id=pm.id AND pp.perfil_id=?
        ORDER BY r.codigo,pm.acao`).all(id, alvo === 'usuario' ? db.prepare('SELECT perfil_id FROM usuarios WHERE id=?').get(id)?.perfil_id || 0 : id);
}

module.exports = { criarAdministradorInicial, entrar, autenticar, sair, verificarPermissao, listarUsuarios, usuarioSalvar,
    garantirAdminRestante, perfis, catalogo, matriz, auditar, hash, senhaHash, permissao, alterarSenha, redefinirSenha, recuperarLocal, resumo, filiaisDoUsuario };

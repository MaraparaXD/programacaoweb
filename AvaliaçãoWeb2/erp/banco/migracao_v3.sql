CREATE TABLE IF NOT EXISTS perfis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL UNIQUE,
    descricao TEXT NOT NULL DEFAULT '',
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
    sistema INTEGER NOT NULL DEFAULT 0 CHECK (sistema IN (0, 1)),
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT,
    setor TEXT,
    perfil_id INTEGER NOT NULL REFERENCES perfis(id),
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
    senha_hash TEXT NOT NULL,
    senha_salt TEXT NOT NULL,
    troca_senha INTEGER NOT NULL DEFAULT 1 CHECK (troca_senha IN (0, 1)),
    ultimo_acesso TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE IF NOT EXISTS rotinas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo INTEGER NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    modulo TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);
CREATE TABLE IF NOT EXISTS permissoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rotina_id INTEGER NOT NULL REFERENCES rotinas(id) ON DELETE CASCADE,
    acao TEXT NOT NULL,
    UNIQUE (rotina_id, acao)
);
CREATE TABLE IF NOT EXISTS perfil_permissoes (
    perfil_id INTEGER NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
    permissao_id INTEGER NOT NULL REFERENCES permissoes(id) ON DELETE CASCADE,
    permitido INTEGER NOT NULL DEFAULT 1 CHECK (permitido IN (0, 1)),
    PRIMARY KEY (perfil_id, permissao_id)
);
CREATE TABLE IF NOT EXISTS usuario_permissoes (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    permissao_id INTEGER NOT NULL REFERENCES permissoes(id) ON DELETE CASCADE,
    permitido INTEGER NOT NULL CHECK (permitido IN (0, 1)),
    PRIMARY KEY (usuario_id, permissao_id)
);
CREATE TABLE IF NOT EXISTS usuario_filiais (
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    filial_id INTEGER NOT NULL REFERENCES filiais(id) ON DELETE CASCADE,
    PRIMARY KEY (usuario_id, filial_id)
);
CREATE TABLE IF NOT EXISTS sessoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    csrf_hash TEXT NOT NULL,
    criada_em INTEGER NOT NULL,
    atividade_em INTEGER NOT NULL,
    expira_em INTEGER NOT NULL,
    revogada_em INTEGER,
    origem TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessoes_usuario ON sessoes(usuario_id, revogada_em);
CREATE INDEX IF NOT EXISTS idx_sessoes_expiracao ON sessoes(expira_em);
CREATE TABLE IF NOT EXISTS auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    operacao TEXT NOT NULL,
    entidade TEXT NOT NULL,
    entidade_id TEXT,
    origem TEXT,
    resultado TEXT NOT NULL,
    anterior_json TEXT,
    posterior_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_auditoria_criado ON auditoria(criado_em);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON auditoria(usuario_id);

INSERT OR IGNORE INTO perfis(codigo, nome, descricao, sistema) VALUES
 ('administrador', 'Administrador', 'Administração completa do ERP.', 1),
 ('gerente', 'Gerente', 'Gestão comercial e operacional.', 1),
 ('vendedor', 'Vendedor', 'Cadastro e acompanhamento de vendas.', 1),
 ('estoquista', 'Estoquista', 'Movimentação e consulta de estoque.', 1),
 ('faturista', 'Faturista', 'Faturamento de pedidos e cargas.', 1),
 ('logistica', 'Logística', 'Separação e expedição de cargas.', 1),
 ('consulta', 'Consulta', 'Acesso somente para consulta.', 1);

INSERT OR IGNORE INTO rotinas(codigo,nome,modulo,descricao) VALUES
 (202,'Fornecedores','cadastros','Cadastro e consulta de fornecedores.'),
 (203,'Produtos','estoque','Cadastro e consulta de produtos.'),
 (302,'Clientes','cadastros','Cadastro e consulta de clientes.'),
 (316,'Digitação de pedidos','vendas','Criação e consulta de pedidos.'),
 (336,'Alteração de pedidos','vendas','Edição e transições de pedidos.'),
 (523,'Planos de pagamento','cadastros','Cadastro e consulta de planos.'),
 (528,'Usuários','administração','Gerenciamento de usuários.'),
 (529,'Catálogo de rotinas','administração','Consulta do catálogo real da API.'),
 (530,'Permissões','administração','Gerenciamento de permissões RBAC.'),
 (901,'Montagem de carga','logística','Montagem e processamento de cargas.'),
 (1122,'Ajuste de estoque','estoque','Ajustes de saldo em estoque.'),
 (1301,'Recebimento','compras','Recebimento de mercadorias.'),
 (1402,'Faturamento de carga','faturamento','Faturamento de cargas.'),
 (1406,'Faturamento por pedido','faturamento','Faturamento de pedidos.'),
 (131,'Acesso a dados','administração','Escopo de filiais e dados sensíveis.'),
 (700,'Relatórios comerciais','relatórios','Consultas e indicadores comerciais.');

INSERT OR IGNORE INTO permissoes(rotina_id,acao)
 SELECT r.id, a.acao FROM rotinas r JOIN (
   SELECT 'consultar' acao UNION ALL SELECT 'criar' UNION ALL SELECT 'editar' UNION ALL SELECT 'excluir'
   UNION ALL SELECT 'ativar' UNION ALL SELECT 'desativar' UNION ALL SELECT 'confirmar' UNION ALL SELECT 'liberar'
   UNION ALL SELECT 'cancelar' UNION ALL SELECT 'faturar' UNION ALL SELECT 'separar' UNION ALL SELECT 'conferir'
   UNION ALL SELECT 'gerenciar' UNION ALL SELECT 'consultar_custos' UNION ALL SELECT 'consultar_financeiro'
 ) a;

INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
 SELECT p.id, pm.id, 1 FROM perfis p JOIN permissoes pm
 JOIN rotinas r ON r.id=pm.rotina_id WHERE p.codigo='administrador';
INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
 SELECT p.id, pm.id, 1 FROM perfis p JOIN permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
 WHERE p.codigo='gerente' AND r.codigo NOT IN (528,529,530,131)
 AND pm.acao IN ('consultar','criar','editar','confirmar','liberar','cancelar','separar','conferir','faturar','consultar_financeiro');
INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
 SELECT p.id, pm.id, 1 FROM perfis p JOIN permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
 WHERE p.codigo='vendedor' AND r.codigo IN (302,316,336,523,203,700)
 AND pm.acao IN ('consultar','criar','editar');
INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
 SELECT p.id, pm.id, 1 FROM perfis p JOIN permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
 WHERE p.codigo='estoquista' AND r.codigo IN (203,1122,901,1301,700)
 AND pm.acao IN ('consultar','criar','editar','confirmar','separar','conferir');
INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
 SELECT p.id, pm.id, 1 FROM perfis p JOIN permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
 WHERE p.codigo='faturista' AND r.codigo IN (1402,1406,901,316,336,700)
 AND pm.acao IN ('consultar','faturar','confirmar');
INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
 SELECT p.id, pm.id, 1 FROM perfis p JOIN permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
 WHERE p.codigo='logistica' AND r.codigo IN (901,203,700)
 AND pm.acao IN ('consultar','separar','conferir');
INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
 SELECT p.id, pm.id, 1 FROM perfis p JOIN permissoes pm JOIN rotinas r ON r.id=pm.rotina_id
 WHERE p.codigo='consulta' AND pm.acao='consultar' AND r.codigo NOT IN (528,530,131);

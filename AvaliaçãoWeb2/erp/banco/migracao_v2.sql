-- Migração 2: transforma o controle de estoque em mini ERP comercial.
-- Mantém os registros existentes de categorias, produtos e movimentações.

CREATE TABLE IF NOT EXISTS fornecedores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    razao_social TEXT NOT NULL CHECK (length(trim(razao_social)) > 0),
    nome_fantasia TEXT,
    cnpj TEXT NOT NULL UNIQUE CHECK (length(cnpj) = 14),
    telefone TEXT,
    email TEXT,
    endereco TEXT,
    cidade TEXT,
    uf TEXT CHECK (uf IS NULL OR length(uf) = 2),
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS planos_pagamento (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE CHECK (length(trim(codigo)) > 0),
    descricao TEXT NOT NULL CHECK (length(trim(descricao)) > 0),
    parcelas INTEGER NOT NULL CHECK (parcelas BETWEEN 1 AND 24),
    prazo_dias INTEGER NOT NULL CHECK (prazo_dias BETWEEN 0 AND 365),
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL CHECK (length(trim(nome)) > 0),
    nome_fantasia TEXT,
    tipo_pessoa TEXT NOT NULL CHECK (tipo_pessoa IN ('F', 'J')),
    documento TEXT NOT NULL UNIQUE,
    telefone TEXT,
    email TEXT,
    endereco TEXT,
    numero TEXT,
    bairro TEXT,
    cidade TEXT,
    uf TEXT CHECK (uf IS NULL OR length(uf) = 2),
    cep TEXT,
    limite_credito_centavos INTEGER NOT NULL DEFAULT 0 CHECK (limite_credito_centavos >= 0),
    plano_pagamento_id INTEGER REFERENCES planos_pagamento(id),
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS filiais (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL UNIQUE,
    cidade TEXT,
    uf TEXT,
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS vendedores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL UNIQUE,
    email TEXT,
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);

-- Novos campos do cadastro de produtos (rotina 203).
ALTER TABLE produtos ADD COLUMN codigo_barras TEXT;
ALTER TABLE produtos ADD COLUMN fornecedor_id INTEGER REFERENCES fornecedores(id);
ALTER TABLE produtos ADD COLUMN unidade TEXT NOT NULL DEFAULT 'UN';
ALTER TABLE produtos ADD COLUMN custo_centavos INTEGER NOT NULL DEFAULT 0 CHECK (custo_centavos >= 0);
ALTER TABLE produtos ADD COLUMN estoque_reservado INTEGER NOT NULL DEFAULT 0 CHECK (estoque_reservado >= 0);
ALTER TABLE produtos ADD COLUMN ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1));
CREATE UNIQUE INDEX IF NOT EXISTS idx_produtos_codigo_barras ON produtos(codigo_barras) WHERE codigo_barras IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_produtos_fornecedor ON produtos(fornecedor_id);

-- A reserva nunca pode ultrapassar o estoque físico.
CREATE TRIGGER IF NOT EXISTS produtos_reserva_valida
BEFORE UPDATE OF estoque, estoque_reservado ON produtos
WHEN NEW.estoque_reservado > NEW.estoque
BEGIN
    SELECT RAISE(ABORT, 'Estoque reservado maior que o estoque físico.');
END;

CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id),
    filial_id INTEGER NOT NULL REFERENCES filiais(id),
    vendedor_id INTEGER NOT NULL REFERENCES vendedores(id),
    plano_pagamento_id INTEGER NOT NULL REFERENCES planos_pagamento(id),
    forma_pagamento TEXT NOT NULL CHECK (forma_pagamento IN ('dinheiro', 'pix', 'boleto', 'cartao', 'transferencia')),
    data_emissao TEXT NOT NULL,
    previsao_entrega TEXT,
    observacoes TEXT,
    status TEXT NOT NULL DEFAULT 'rascunho'
        CHECK (status IN ('rascunho', 'pendente', 'liberado', 'em_separacao', 'faturado', 'cancelado')),
    subtotal_centavos INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_centavos >= 0),
    desconto_centavos INTEGER NOT NULL DEFAULT 0 CHECK (desconto_centavos >= 0),
    total_centavos INTEGER NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_pedidos_status ON pedidos(status);
CREATE INDEX IF NOT EXISTS idx_pedidos_cliente ON pedidos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_emissao ON pedidos(data_emissao);

CREATE TABLE IF NOT EXISTS pedido_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    produto_id INTEGER NOT NULL REFERENCES produtos(id),
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    preco_unitario_centavos INTEGER NOT NULL CHECK (preco_unitario_centavos > 0),
    desconto_percentual INTEGER NOT NULL DEFAULT 0 CHECK (desconto_percentual BETWEEN 0 AND 100),
    desconto_centavos INTEGER NOT NULL DEFAULT 0 CHECK (desconto_centavos >= 0),
    total_centavos INTEGER NOT NULL CHECK (total_centavos >= 0),
    UNIQUE (pedido_id, produto_id)
);
CREATE INDEX IF NOT EXISTS idx_pedido_itens_produto ON pedido_itens(produto_id);

CREATE TABLE IF NOT EXISTS recebimentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fornecedor_id INTEGER NOT NULL REFERENCES fornecedores(id),
    documento TEXT NOT NULL CHECK (length(trim(documento)) > 0),
    data_recebimento TEXT NOT NULL,
    observacoes TEXT,
    status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmado')),
    total_centavos INTEGER NOT NULL DEFAULT 0 CHECK (total_centavos >= 0),
    confirmado_em TEXT,
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (fornecedor_id, documento)
);

CREATE TABLE IF NOT EXISTS recebimento_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recebimento_id INTEGER NOT NULL REFERENCES recebimentos(id) ON DELETE CASCADE,
    produto_id INTEGER NOT NULL REFERENCES produtos(id),
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    custo_unitario_centavos INTEGER NOT NULL CHECK (custo_unitario_centavos >= 0),
    total_centavos INTEGER NOT NULL CHECK (total_centavos >= 0),
    UNIQUE (recebimento_id, produto_id)
);
CREATE INDEX IF NOT EXISTS idx_recebimento_itens_produto ON recebimento_itens(produto_id);

CREATE TABLE IF NOT EXISTS cargas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    motorista TEXT NOT NULL CHECK (length(trim(motorista)) > 0),
    veiculo TEXT NOT NULL CHECK (length(trim(veiculo)) > 0),
    placa TEXT NOT NULL,
    destino TEXT NOT NULL CHECK (length(trim(destino)) > 0),
    data_prevista TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'aberta'
        CHECK (status IN ('aberta', 'em_separacao', 'conferida', 'faturada', 'cancelada')),
    criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- "ativo" indica vínculo com carga não cancelada; o índice parcial impede duas cargas ativas por pedido.
CREATE TABLE IF NOT EXISTS carga_pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    carga_id INTEGER NOT NULL REFERENCES cargas(id),
    pedido_id INTEGER NOT NULL REFERENCES pedidos(id),
    ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
    UNIQUE (carga_id, pedido_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_carga_pedido_ativo ON carga_pedidos(pedido_id) WHERE ativo = 1;

-- pedido_id único impede faturamento duplicado do mesmo pedido.
CREATE TABLE IF NOT EXISTS faturamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER NOT NULL UNIQUE REFERENCES pedidos(id),
    carga_id INTEGER REFERENCES cargas(id),
    comprovante TEXT NOT NULL UNIQUE,
    valor_centavos INTEGER NOT NULL CHECK (valor_centavos >= 0),
    data_faturamento TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_faturamentos_data ON faturamentos(data_faturamento);

-- Reconstrói movimentacoes para aceitar novos tipos e vínculos, copiando o histórico.
CREATE TABLE movimentacoes_nova (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    produto_id INTEGER NOT NULL REFERENCES produtos(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'venda', 'ajuste_entrada', 'ajuste_saida', 'recebimento', 'faturamento')),
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    preco_centavos INTEGER NOT NULL CHECK (preco_centavos >= 0),
    valor_centavos INTEGER NOT NULL DEFAULT 0 CHECK (valor_centavos >= 0),
    justificativa TEXT,
    pedido_id INTEGER REFERENCES pedidos(id),
    recebimento_id INTEGER REFERENCES recebimentos(id),
    data TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
INSERT INTO movimentacoes_nova (id, produto_id, tipo, quantidade, preco_centavos, valor_centavos, data)
    SELECT id, produto_id, tipo, quantidade, preco_centavos, quantidade * preco_centavos, datetime(data, 'localtime')
    FROM movimentacoes;
DROP TABLE movimentacoes;
ALTER TABLE movimentacoes_nova RENAME TO movimentacoes;
CREATE INDEX IF NOT EXISTS idx_movimentacoes_produto ON movimentacoes(produto_id);
CREATE INDEX IF NOT EXISTS idx_movimentacoes_tipo_data ON movimentacoes(tipo, data);
CREATE UNIQUE INDEX IF NOT EXISTS idx_movimentacao_faturamento ON movimentacoes(pedido_id, produto_id) WHERE tipo = 'faturamento';

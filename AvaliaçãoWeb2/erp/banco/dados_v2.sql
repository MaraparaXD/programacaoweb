-- Dados fictícios de cadastro da migração 2 (sem informações reais).

INSERT OR IGNORE INTO categorias (nome) VALUES ('Limpeza'), ('Embalagens');

INSERT OR IGNORE INTO fornecedores (razao_social, nome_fantasia, cnpj, telefone, email, endereco, cidade, uf, ativo) VALUES
    ('Distribuidora Papel Norte Ltda', 'Papel Norte', '44555666000181', '(93) 3500-1001', 'vendas@papelnorte.exemplo', 'Rua das Indústrias, 100', 'Santarém', 'PA', 1),
    ('Tecno Atacado Comércio de Informática Ltda', 'TecnoAtacado', '77888999000181', '(91) 3200-2002', 'comercial@tecnoatacado.exemplo', 'Av. Central, 2000', 'Belém', 'PA', 1),
    ('Office Prime Suprimentos Ltda', 'Office Prime', '10203040000194', '(92) 3300-3003', 'contato@officeprime.exemplo', 'Rua do Comércio, 300', 'Manaus', 'AM', 1),
    ('Limpa Bem Produtos de Limpeza Ltda', 'Limpa Bem', '50607080000116', '(93) 3500-4004', 'pedidos@limpabem.exemplo', 'Travessa Tapajós, 45', 'Santarém', 'PA', 1),
    ('Embalagens Modelo Ltda', 'Embalagens Modelo', '25262728000112', '(93) 3500-5005', 'sac@embalagensmodelo.exemplo', 'Rodovia Fictícia, km 5', 'Santarém', 'PA', 0);

INSERT OR IGNORE INTO planos_pagamento (codigo, descricao, parcelas, prazo_dias) VALUES
    ('AV', 'Pagamento à vista', 1, 0),
    ('15D', '15 dias', 1, 15),
    ('30D', '30 dias', 1, 30),
    ('3060', '30/60 dias', 2, 30);

INSERT OR IGNORE INTO filiais (nome, cidade, uf) VALUES
    ('Matriz Santarém', 'Santarém', 'PA'),
    ('Filial Belém', 'Belém', 'PA');

INSERT OR IGNORE INTO vendedores (nome, email) VALUES
    ('Ana Souza', 'ana.souza@minierp.exemplo'),
    ('Bruno Lima', 'bruno.lima@minierp.exemplo'),
    ('Carla Mendes', 'carla.mendes@minierp.exemplo');

INSERT OR IGNORE INTO clientes (nome, nome_fantasia, tipo_pessoa, documento, telefone, email, endereco, numero, bairro, cidade, uf, cep, limite_credito_centavos, plano_pagamento_id, ativo) VALUES
    ('Mercadinho Bom Preço Ltda', 'Bom Preço', 'J', '90807060000103', '(93) 99100-0001', 'compras@bompreco.exemplo', 'Rua A', '10', 'Centro', 'Santarém', 'PA', '68005000', 500000, (SELECT id FROM planos_pagamento WHERE codigo = '30D'), 1),
    ('Papelaria Estrela Ltda', 'Estrela', 'J', '12131415000183', '(93) 99100-0002', 'estrela@papelaria.exemplo', 'Av. B', '220', 'Aldeia', 'Santarém', 'PA', '68040000', 300000, (SELECT id FROM planos_pagamento WHERE codigo = '3060'), 1),
    ('Escola Aprender Mais Ltda', 'Aprender Mais', 'J', '16171819000151', '(91) 99100-0003', 'financeiro@aprendermais.exemplo', 'Rua C', '35', 'Nazaré', 'Belém', 'PA', '66035000', 1000000, (SELECT id FROM planos_pagamento WHERE codigo = '30D'), 1),
    ('João da Silva Teste', NULL, 'F', '12345678909', '(93) 99100-0004', 'joao.teste@email.exemplo', 'Travessa D', '4', 'Prainha', 'Santarém', 'PA', '68005100', 50000, (SELECT id FROM planos_pagamento WHERE codigo = 'AV'), 1),
    ('Maria Oliveira Exemplo', NULL, 'F', '98765432100', '(93) 99100-0005', 'maria.exemplo@email.exemplo', 'Rua E', '58', 'Santa Clara', 'Santarém', 'PA', '68005200', 100000, (SELECT id FROM planos_pagamento WHERE codigo = '15D'), 1),
    ('Comercial Antigo Ltda', 'Antigo', 'J', '21222324000144', '(93) 99100-0006', NULL, 'Rua F', '99', 'Centro', 'Santarém', 'PA', '68005300', 0, NULL, 0);

-- Completa os dez produtos originais com código de barras, fornecedor, unidade e custo.
UPDATE produtos SET codigo_barras = '7890000000011', fornecedor_id = 1, custo_centavos = 1100 WHERE id = 1 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000028', fornecedor_id = 1, custo_centavos = 120 WHERE id = 2 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000035', fornecedor_id = 1, custo_centavos = 380 WHERE id = 3 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000042', fornecedor_id = 1, custo_centavos = 1800, unidade = 'PCT' WHERE id = 4 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000059', fornecedor_id = 2, custo_centavos = 2600 WHERE id = 5 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000066', fornecedor_id = 2, custo_centavos = 5200 WHERE id = 6 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000073', fornecedor_id = 2, custo_centavos = 1300 WHERE id = 7 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000080', fornecedor_id = 3, custo_centavos = 600 WHERE id = 8 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000097', fornecedor_id = 3, custo_centavos = 1400 WHERE id = 9 AND codigo_barras IS NULL;
UPDATE produtos SET codigo_barras = '7890000000103', fornecedor_id = 3, custo_centavos = 2200 WHERE id = 10 AND codigo_barras IS NULL;

INSERT OR IGNORE INTO produtos (nome, categoria_id, preco_centavos, estoque, estoque_minimo, codigo_barras, fornecedor_id, unidade, custo_centavos) VALUES
    ('Detergente neutro 500 ml', (SELECT id FROM categorias WHERE nome = 'Limpeza'), 390, 48, 12, '7890000000110', 4, 'UN', 210),
    ('Desinfetante 2 L', (SELECT id FROM categorias WHERE nome = 'Limpeza'), 1290, 30, 8, '7890000000127', 4, 'UN', 720),
    ('Papel toalha (fardo com 12)', (SELECT id FROM categorias WHERE nome = 'Limpeza'), 5490, 10, 4, '7890000000134', 4, 'FD', 3600),
    ('Caixa de papelão média', (SELECT id FROM categorias WHERE nome = 'Embalagens'), 450, 100, 20, '7890000000141', 1, 'UN', 220),
    ('Fita adesiva transparente', (SELECT id FROM categorias WHERE nome = 'Embalagens'), 690, 40, 10, '7890000000158', 3, 'UN', 350),
    ('Saco plástico (pacote com 50)', (SELECT id FROM categorias WHERE nome = 'Embalagens'), 1590, 25, 6, '7890000000165', 1, 'PCT', 900);

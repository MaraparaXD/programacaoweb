-- Movimento comercial fictício aplicado apenas em bancos novos.
-- Os saldos e reservas abaixo são coerentes com os pedidos e recebimentos inseridos.

-- Recebimento 1 confirmado (entrada de 10 teclados e 10 mouses).
INSERT INTO recebimentos (id, fornecedor_id, documento, data_recebimento, observacoes, status, total_centavos, confirmado_em)
    VALUES (1, 2, 'NF 1520', date('now', 'localtime', '-7 days'), 'Reposição de informática', 'confirmado', 78000, datetime('now', 'localtime', '-7 days'));
INSERT INTO recebimento_itens (recebimento_id, produto_id, quantidade, custo_unitario_centavos, total_centavos) VALUES
    (1, 6, 10, 5200, 52000),
    (1, 5, 10, 2600, 26000);
UPDATE produtos SET estoque = estoque + 10 WHERE id IN (5, 6);
INSERT INTO movimentacoes (produto_id, tipo, quantidade, preco_centavos, valor_centavos, recebimento_id, justificativa, data) VALUES
    (6, 'recebimento', 10, 5200, 52000, 1, 'Recebimento 1 - NF 1520', datetime('now', 'localtime', '-7 days')),
    (5, 'recebimento', 10, 2600, 26000, 1, 'Recebimento 1 - NF 1520', datetime('now', 'localtime', '-7 days'));

-- Recebimento 2 aguardando confirmação.
INSERT INTO recebimentos (id, fornecedor_id, documento, data_recebimento, observacoes, total_centavos)
    VALUES (2, 1, 'NF 8841', date('now', 'localtime'), 'Aguardando conferência', 29400);
INSERT INTO recebimento_itens (recebimento_id, produto_id, quantidade, custo_unitario_centavos, total_centavos) VALUES
    (2, 3, 30, 380, 11400),
    (2, 4, 10, 1800, 18000);

-- Pedido 1 faturado.
INSERT INTO pedidos (id, cliente_id, filial_id, vendedor_id, plano_pagamento_id, forma_pagamento, data_emissao, previsao_entrega, observacoes, status, subtotal_centavos, desconto_centavos, total_centavos)
    VALUES (1, 1, 1, 1, 3, 'boleto', date('now', 'localtime', '-6 days'), date('now', 'localtime', '-4 days'), 'Entregar no período da manhã', 'faturado', 14450, 500, 13950);
INSERT INTO pedido_itens (pedido_id, produto_id, quantidade, preco_unitario_centavos, desconto_percentual, desconto_centavos, total_centavos) VALUES
    (1, 1, 5, 1890, 0, 0, 9450),
    (1, 2, 20, 250, 10, 500, 4500);
UPDATE produtos SET estoque = estoque - 5 WHERE id = 1;
UPDATE produtos SET estoque = estoque - 20 WHERE id = 2;
INSERT INTO faturamentos (id, pedido_id, comprovante, valor_centavos, data_faturamento)
    VALUES (1, 1, 'CI-000001', 13950, datetime('now', 'localtime', '-5 days'));
INSERT INTO movimentacoes (produto_id, tipo, quantidade, preco_centavos, valor_centavos, pedido_id, justificativa, data) VALUES
    (1, 'faturamento', 5, 1890, 9450, 1, 'Faturamento do pedido 1', datetime('now', 'localtime', '-5 days')),
    (2, 'faturamento', 20, 250, 4500, 1, 'Faturamento do pedido 1', datetime('now', 'localtime', '-5 days'));

-- Pedido 2 liberado (reserva estoque).
INSERT INTO pedidos (id, cliente_id, filial_id, vendedor_id, plano_pagamento_id, forma_pagamento, data_emissao, previsao_entrega, status, subtotal_centavos, desconto_centavos, total_centavos)
    VALUES (2, 3, 2, 2, 3, 'boleto', date('now', 'localtime', '-2 days'), date('now', 'localtime', '+3 days'), 'liberado', 16940, 249, 16691);
INSERT INTO pedido_itens (pedido_id, produto_id, quantidade, preco_unitario_centavos, desconto_percentual, desconto_centavos, total_centavos) VALUES
    (2, 4, 4, 2990, 0, 0, 11960),
    (2, 9, 2, 2490, 5, 249, 4731);
UPDATE produtos SET estoque_reservado = estoque_reservado + 4 WHERE id = 4;
UPDATE produtos SET estoque_reservado = estoque_reservado + 2 WHERE id = 9;

-- Pedido 3 pendente (reserva estoque).
INSERT INTO pedidos (id, cliente_id, filial_id, vendedor_id, plano_pagamento_id, forma_pagamento, data_emissao, previsao_entrega, status, subtotal_centavos, desconto_centavos, total_centavos)
    VALUES (3, 2, 1, 3, 4, 'boleto', date('now', 'localtime', '-1 days'), date('now', 'localtime', '+5 days'), 'pendente', 20150, 0, 20150);
INSERT INTO pedido_itens (pedido_id, produto_id, quantidade, preco_unitario_centavos, desconto_percentual, desconto_centavos, total_centavos) VALUES
    (3, 5, 3, 4990, 0, 0, 14970),
    (3, 7, 2, 2590, 0, 0, 5180);
UPDATE produtos SET estoque_reservado = estoque_reservado + 3 WHERE id = 5;
UPDATE produtos SET estoque_reservado = estoque_reservado + 2 WHERE id = 7;

-- Pedido 4 em rascunho (não reserva estoque).
INSERT INTO pedidos (id, cliente_id, filial_id, vendedor_id, plano_pagamento_id, forma_pagamento, data_emissao, status, subtotal_centavos, desconto_centavos, total_centavos)
    VALUES (4, 4, 1, 1, 1, 'dinheiro', date('now', 'localtime'), 'rascunho', 2580, 0, 2580);
INSERT INTO pedido_itens (pedido_id, produto_id, quantidade, preco_unitario_centavos, desconto_percentual, desconto_centavos, total_centavos) VALUES
    (4, 8, 2, 1290, 0, 0, 2580);

-- Pedido 5 liberado (disponível para montagem de carga).
INSERT INTO pedidos (id, cliente_id, filial_id, vendedor_id, plano_pagamento_id, forma_pagamento, data_emissao, previsao_entrega, status, subtotal_centavos, desconto_centavos, total_centavos)
    VALUES (5, 5, 1, 2, 2, 'pix', date('now', 'localtime'), date('now', 'localtime', '+2 days'), 'liberado', 4920, 0, 4920);
INSERT INTO pedido_itens (pedido_id, produto_id, quantidade, preco_unitario_centavos, desconto_percentual, desconto_centavos, total_centavos) VALUES
    (5, 11, 6, 390, 0, 0, 2340),
    (5, 12, 2, 1290, 0, 0, 2580);
UPDATE produtos SET estoque_reservado = estoque_reservado + 6 WHERE id = 11;
UPDATE produtos SET estoque_reservado = estoque_reservado + 2 WHERE id = 12;

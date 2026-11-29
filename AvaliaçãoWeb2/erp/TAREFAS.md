# Estado das funcionalidades

## Concluído

- [x] Preservar as rotas de produtos, categorias, movimentações e relatório da etapa anterior.
- [x] Criar migração SQLite versionada e idempotente sem apagar as tabelas nem os dados anteriores.
- [x] Manter produtos iniciais e adicionar cadastros fictícios de fornecedores, clientes, planos, filiais e vendedores.
- [x] Implementar validações e CRUD de produtos, fornecedores, clientes e planos de pagamento na API.
- [x] Implementar pesquisa no servidor, paginação e ordenação nas listagens pertinentes.
- [x] Implementar estoque físico, reservado e disponível; impedir vendas e ajustes acima do disponível.
- [x] Implementar pedidos em rascunho, cálculo de valores no servidor, reservas, edição elegível, liberação e cancelamento.
- [x] Implementar recebimento com confirmação atômica e prevenção de confirmação duplicada.
- [x] Implementar carga, vínculo exclusivo do pedido, separação, conferência e faturamento.
- [x] Implementar faturamento por pedido sem carga e comprovante acadêmico sem valor fiscal.
- [x] Implementar indicadores e agregações SQL para painel e relatórios.
- [x] Conectar à interface cadastros básicos, digitação de pedidos, recebimentos, cargas, ajustes e movimentações.
- [x] Atualizar README, declarar limitações e consultar material público oficial do WinThor.
- [x] Validar inicialização idempotente, sintaxe JavaScript e testes de API com bancos temporários.

## Pendente

- [ ] Completar na interface as telas de edição/exclusão de clientes, fornecedores e planos; a API já oferece CRUD.
- [ ] Implementar edição de pedidos pela tela 336 e visualização detalhada de itens/carga.
- [ ] Adicionar filtros visuais por período e tabelas de vendas por categoria/produtos mais vendidos.
- [ ] Executar testes manuais em navegador de desktop e tela estreita.
- [ ] Preencher no README a declaração de Gemini/Antigravity caso o grupo confirme uso e etapa.
- [ ] Fazer revisão acadêmica final com os integrantes e confirmar tema com o professor.

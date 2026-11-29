# Estado das funcionalidades

## Concluído

- [x] Preservar rotas e dados da etapa anterior com migração SQLite idempotente.
- [x] Manter pelo menos dez produtos iniciais e cadastros/operações fictícios de demonstração.
- [x] Implementar CRUD, validação e detalhes por ID para produtos, clientes, fornecedores e planos.
- [x] Oferecer edição, exclusão protegida por dependências e inativação de cadastros comerciais na interface.
- [x] Implementar busca, paginação e ordenação no servidor nas listagens compatíveis.
- [x] Implementar estoque físico, reservado e disponível; impedir saídas sobre reservas.
- [x] Implementar pedido com múltiplos itens e edição pela rotina 336 em rascunho/pendente com recálculo e reservas atômicas.
- [x] Implementar recebimento com vários itens, confirmação atômica e consulta detalhada.
- [x] Implementar carga com consolidação, separação, conferência, cancelamento e faturamento.
- [x] Implementar faturamento direto por pedido, comprovante interno e detalhes.
- [x] Implementar filtros visuais por período e agregações SQL para relatórios.
- [x] Padronizar formulários, tabelas, botões, mensagens, estados vazios e responsividade.
- [x] Revisar ações da interface e rotas de detalhe para todos os módulos comerciais.
- [x] Preparar classificação central de módulo/operação para futura verificação de permissões em `acesso.js`, sem implementar IAM.
- [x] Atualizar README e matriz acadêmica com evidências reais.
- [x] Validar `npm test`, inicialização repetida, sintaxe e fluxos de detalhe/edição no Chrome headless.

## Fora desta etapa

- [ ] Implementar autenticação, IAM ou RBAC após receber a especificação própria.
- [ ] Publicar/deployar em produção quando houver autorização e configuração.
- [ ] Confirmar com o grupo a declaração da ferramenta Gemini/Antigravity, caso tenha sido usada.
- [ ] Executar revisão acadêmica final dos integrantes e confirmar os critérios do professor.

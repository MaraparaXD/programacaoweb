# Matriz de conformidade acadêmica

Esta matriz registra a implementação observada nesta branch e a validação realmente executada. O ERP não contém uma cópia do PDF do professor; os requisitos avaliados abaixo consolidam a proposta e os critérios acadêmicos já documentados no repositório e no escopo do projeto.

## Requisitos obrigatórios

| Requisito | Situação | Evidência |
|---|---|---|
| API REST própria e servidor HTTP local | Atendido | `servidor.js`; rotas em `README.md` |
| Banco persistente e script de inicialização | Atendido | SQLite; `npm run banco`; migração versionada sem apagar registros |
| Pelo menos dez registros iniciais | Atendido | Dez produtos legados mais seis produtos fictícios |
| CRUD completo de produtos pela interface | Atendido | Cadastro, detalhe, edição, exclusão e busca com Fetch |
| Fetch e atualização da tela sem F5 | Atendido | Formulários e ações de tabelas atualizam módulos após resposta |
| Mensagens visíveis de sucesso e erro | Atendido | Região `aria-live`; erros HTTP apresentados ao usuário |
| Validação de campos e tratamento de requisições inválidas | Atendido | Validação no navegador e servidor; testes de erros HTTP |
| README e execução documentada | Atendido | Instalação, banco, servidor e testes documentados no README |
| Responsividade e acessibilidade básica | Atendido | CSS responsivo; formulários rotulados e feedback com `aria-live` |

## Bônus acadêmicos

| Requisito | Situação | Evidência |
|---|---|---|
| Pesquisa executada no servidor | Atendido | Produtos, pedidos e cadastros com filtros SQL |
| Tela dedicada de detalhes | Atendido | Diálogo para produtos, clientes, fornecedores, planos, pedidos, recebimentos, cargas e faturamentos; dados consultados por ID |
| Paginação e ordenação | Atendido na API | Listagens compatíveis aceitam paginação e ordenação; a interface carrega os resultados sem controles de página |
| Tabelas relacionadas | Atendido | Clientes/pedidos, produtos/categorias/fornecedores, cargas/pedidos e recebimentos/itens |
| Relatórios com agregações no banco | Atendido | Totais, vendas por categoria e produtos vendidos usam `COUNT`, `SUM` e `GROUP BY` |

## Validação executada

- `npm test`: **16 testes passaram, nenhum falhou**; inclui CRUD, migração de banco antigo, atualização de pedido confirmado, reserva/rollback, recebimento duplicado, cargas, faturamento, persistência e classificação das rotas para o futuro verificador central.
- `npm run banco`: executado duas vezes, sem duplicar os dados iniciais.
- `node --check` nos arquivos JavaScript e `git diff --check`: sem erros.
- Chrome headless com banco temporário: carregamento da API, detalhes/edição de cliente, edição de pedido, recebimento com múltiplos itens e submissão dos filtros de relatório confirmados.

## Fora do escopo desta etapa

Autenticação, IAM, RBAC e deploy em produção não foram implementados. A interface não oferece controle visual de páginas para resultados paginados; a API possui os parâmetros. A confirmação acadêmica de uso de Gemini/Antigravity continua a cargo do grupo, pois não há evidência desse uso neste ciclo.

# Mini ERP Comercial

Projeto acadêmico da segunda avaliação em grupo de Programação Web, inspirado em rotinas de distribuição do TOTVS WinThor. É uma implementação independente, sem vínculo oficial com a TOTVS e sem uso de código, marca ou ativos proprietários.

## Integrantes

- Tiago Marapara Leão — matrícula 2024013680
- Sander Alex de Amorim Feitosa — matrícula 2024004804

## Objetivo e arquitetura

O sistema integra cadastros comerciais, pedidos, estoque, recebimentos, expedição e faturamento em uma aplicação local. A interface HTML/CSS/JavaScript usa Fetch API para chamar uma API REST própria, servida por HTTP com módulos nativos do Node.js. O SQLite guarda os dados em arquivo local e oferece chaves estrangeiras e transações sem exigir um servidor de banco separado. Valores monetários são armazenados como centavos inteiros.

Tecnologias: Node.js 22.13 ou superior, `node:http`, `node:sqlite`, SQLite, HTML5, CSS3, JavaScript puro e Fetch API. Não há frameworks ou dependências de produção.

As rotas passam por uma classificação central em `acesso.js`, que identifica módulo e operação e oferece um ponto de extensão para um verificador futuro. Nesta entrega o verificador permanece permissivo: não há autenticação nem autorização ativa.

## Banco e dados de demonstração

As tabelas originais `categorias`, `produtos` e `movimentacoes` são mantidas e atualizadas por migração versionada (`PRAGMA user_version`). O script não remove registros existentes. As tabelas comerciais incluem `fornecedores`, `clientes`, `vendedores`, `filiais`, `planos_pagamento`, `pedidos`, `pedido_itens`, `recebimentos`, `recebimento_itens`, `cargas`, `carga_pedidos` e `faturamentos`, com chaves estrangeiras, restrições e índices.

O primeiro banco recebe mais de dez produtos, cadastros e operações fictícias para demonstração. Repetir a inicialização não duplica os dados. O arquivo `banco/erp.sqlite` é local e ignorado pelo Git; os scripts SQL são a fonte reproduzível.

## Instalação e execução

1. Instale Node.js 22.13 ou superior.
2. No terminal, entre nesta pasta (`AvaliaçãoWeb2/erp`).
3. Inicialize ou atualize o banco: `npm run banco`.
4. Inicie o servidor: `npm start`.
5. Abra <http://127.0.0.1:3000>.
6. Rode os testes em outro terminal: `npm test`.

Não é necessário `npm install`: o projeto usa módulos nativos. Para preservar os registros, não apague o arquivo SQLite. Os testes usam banco temporário.

## Rotinas disponíveis

| Rotina | Módulo | Implementação |
|---|---|---|
| 1122 | Ajuste de entrada/saída de estoque | Justificativa obrigatória; respeita reservas |
| 202 | Fornecedores | CRUD e detalhes na interface; dependências bloqueiam exclusão |
| 203 | Produtos | CRUD e detalhes na interface; estoque muda por movimentação |
| 302 | Clientes | CRUD, detalhes e inativação na interface; histórico bloqueia exclusão |
| 316 | Digitação de pedido | Múltiplos itens, rascunho e cálculo no servidor |
| 336 | Alteração/liberação de pedido | Consulta filtrada, detalhes, edição de rascunho/pendente e transições validadas |
| 523 | Planos de pagamento | CRUD, detalhes e valores iniciais na interface |
| 901 | Montagem de carga | Pedidos liberados, separação, conferência e faturamento da carga |
| 1301 | Recebimento | Confirmação transacional com entrada de estoque |
| 1402 | Faturamento de carga | Disponível após conferência |
| 1406 | Faturamento por pedido | Disponível para pedido liberado sem carga ativa |

### Regras principais

- Estoque disponível é o estoque físico menos as reservas. Rascunhos não reservam; pedidos confirmados reservam; cancelamento libera; faturamento baixa físico e reserva na mesma transação.
- O servidor calcula os preços e totais do pedido a partir do preço cadastrado. Descontos são percentuais inteiros limitados a 50% por item.
- Saídas avulsas e ajustes não consomem quantidade reservada. Erros em recebimento, carga ou faturamento provocam rollback.
- Um pedido não pode estar em duas cargas ativas nem ser faturado duas vezes. Recebimentos confirmados não podem ser confirmados novamente.
- O comprovante de faturamento é interno e acadêmico, sem valor fiscal. Não há emissão de NF-e, integração SEFAZ, tributos complexos, transportadoras ou pagamento real.

## API REST

| Método e rota | Uso |
|---|---|
| `GET/POST /api/produtos` | Lista e cadastra produtos; aceita `nome`, `busca`, filtros, paginação e ordenação |
| `GET/PUT/DELETE /api/produtos/:id` | Consulta detalhes, altera cadastro ou exclui produto sem histórico |
| `GET /api/categorias` | Lista categorias |
| `GET/POST /api/clientes` | Lista/cadastra clientes |
| `GET/PUT/DELETE /api/clientes/:id` | Consulta/altera/exclui cliente sem pedidos |
| `PATCH /api/clientes/:id/status` | Ativa ou inativa cliente |
| `GET/POST /api/fornecedores` | Lista/cadastra fornecedores |
| `GET/PUT/DELETE /api/fornecedores/:id` | Consulta/altera/exclui fornecedor sem vínculos |
| `GET/POST /api/planos-pagamento` | Lista/cadastra condições de pagamento |
| `GET/PUT/DELETE /api/planos-pagamento/:id` | Consulta/altera/exclui condição sem vínculos |
| `GET /api/vendedores`, `GET /api/filiais` | Lista cadastros auxiliares |
| `GET/POST /api/pedidos` | Consulta com filtros ou cria pedido |
| `GET/PUT /api/pedidos/:id` | Consulta detalhes ou altera pedido elegível |
| `POST /api/pedidos/:id/confirmar`, `/liberar`, `/cancelar`, `/faturar` | Transições do pedido e faturamento individual |
| `GET/POST /api/recebimentos` | Consulta ou registra recebimento |
| `GET /api/recebimentos/:id` | Consulta cabeçalho, fornecedor e itens recebidos |
| `POST /api/recebimentos/:id/confirmar` | Confirma recebimento uma única vez |
| `GET/POST /api/cargas` | Consulta ou cria carga |
| `GET /api/cargas/:id` | Detalha carga e produtos consolidados |
| `POST /api/cargas/:id/separar`, `/conferir`, `/cancelar`, `/faturar` | Atualiza a carga ou fatura pedidos conferidos |
| `GET /api/faturamentos` | Lista comprovantes internos |
| `GET /api/faturamentos/:id` | Consulta comprovante e itens do pedido faturado |
| `GET /api/movimentacoes`, `POST /api/movimentacoes` | Histórico, entrada ou venda avulsa |
| `POST /api/estoque/ajustes` | Ajuste de estoque com justificativa |
| `GET /api/relatorio`, `GET /api/dashboard` | Indicadores e agregações SQL; aceitam período `inicio`/`fim` |

Listagens aceitam `pagina` e `limite` (até 100) e devolvem `{itens, total}` quando paginadas. Sem paginação, as rotas de produtos, clientes e fornecedores preservam o retorno em lista usado pela interface anterior.

## Interface

O menu navega entre painel, relatórios, cadastros, pedidos, recebimentos, cargas, faturamentos, produtos e movimentações. As tabelas comerciais oferecem detalhes por ID, edição e exclusão/inativação quando a regra permite. A rotina 336 permite filtrar, consultar e editar pedidos em rascunho ou pendentes. O recebimento aceita vários itens; cargas expõem separação, conferência, cancelamento e faturamento. A interface tem layout responsivo e feedback sem recarregar a página.

## Testes

`npm test` cria bancos SQLite temporários e cobre CRUD básico de produtos, clientes, fornecedores e planos; validações; persistência; migração de banco legado; recebimento duplicado; reservas e rollback; carga; faturamento, transições e classificação central de operações. A execução validada neste ciclo passou com 16 testes (16 aprovados, 0 falhos). O Chrome headless verificou detalhes e edição de cliente/pedido, recebimento com vários itens e filtros de relatório.

## Limitações

Aplicação acadêmica local, sem autenticação/autorização ativa e sem concorrência de múltiplos usuários em escala. O ponto de extensão central para permissões está em `acesso.js`; IAM/RBAC ficam para a especificação e etapa futuras. A interface não oferece controles de página para listagens paginadas, embora a API aceite paginação. Fluxos fiscais, integração externa, separação por coletor, transportadora e contas a receber estão fora do escopo.

A [matriz de conformidade acadêmica](MATRIZ_CONFORMIDADE.md) registra requisitos, evidências e validações executadas.

## Referências consultadas

- [TOTVS Central — rotina 316 e tipos de pedido](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56846594007571-WINT-Quais-os-tipos-de-venda-realizados-na-rotina-316)
- [TOTVS Central — entrada manual de mercadoria na rotina 1301](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56864257677075-WINT-Como-realizar-a-entrada-de-mercadoria-manual-na-rotina-1301)
- [TOTVS Central — montagem de carga na rotina 901](https://centraldeatendimento.totvs.com/hc/pt-br/articles/360026348172-WINT-Como-montar-um-carregamento-na-rotina-901)
- [TOTVS Central — faturamento na rotina 1402](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56846694063123-WINT-Como-gerar-faturamento-na-rotina-1402)
- [TOTVS Central — faturamento por pedido na rotina 1406](https://centraldeatendimento.totvs.com/hc/pt-br/articles/56863851294227-WINT-Como-gerar-um-faturamento-por-pedido-atrav%C3%A9s-da-rotina-1406)
- [Node.js HTTP](https://nodejs.org/api/http.html), [Node.js SQLite](https://nodejs.org/api/sqlite.html) e [Node.js Test Runner](https://nodejs.org/api/test.html)
- [SQLite SQL](https://www.sqlite.org/lang.html) e [MDN Fetch API](https://developer.mozilla.org/pt-BR/docs/Web/API/Fetch_API)

## Declaração de uso de ferramentas de IA

Este ciclo foi implementado com apoio do ChatGPT/Codex para leitura do repositório, implementação, revisão, documentação e testes. A versão anterior do README registra o uso de Claude como apoio na revisão da segunda etapa. Não há evidência neste ciclo de uso do Google Antigravity/Gemini; essa participação deve ser preenchida pelo grupo somente se de fato ocorreu, indicando a etapa correspondente. O grupo deve revisar e compreender o código antes da entrega acadêmica.

# Mini ERP Comercial

Projeto acadêmico da segunda avaliação em grupo de Programação Web, inspirado em rotinas comerciais do TOTVS WinThor. É uma implementação independente, sem vínculo oficial com a TOTVS e sem uso de código ou ativos proprietários.

## Integrantes

- Tiago Marapara Leão — matrícula 2024013680
- Sander Alex de Amorim Feitosa — matrícula 2024004804

## Arquitetura

Aplicação monolítica em Node.js, API REST própria, HTML/CSS/JavaScript puro com módulos ES e Fetch API. Usa `node:http`, `node:crypto`, `node:sqlite` e SQLite em arquivo, sem frameworks ou dependências de produção. Valores monetários ficam em centavos inteiros. `acesso.js` classifica rotas e centraliza a checagem de permissões antes dos handlers comerciais.

O front-end usa login independente em `/login`, shell responsivo com sidebar e busca de rotinas, roteamento por hash e um módulo por domínio em `public/js/modulos`. Cada troca de rota carrega apenas o módulo e os dados autorizados daquela tela. Formulários, filtros, paginação, tabelas, diálogos, confirmações, detalhes e mensagens reutilizam componentes nativos compartilhados.

O banco original e as tabelas comerciais são preservados. As migrações chegam à versão 4 e adicionam identidade, perfis, permissões, filiais, sessões e auditoria sem apagar os registros existentes. O banco local padrão é `banco/erp.sqlite`; em produção, `ERP_BANCO` aponta para `/var/lib/minierp/erp.sqlite`.

## Execução local

Requisitos: Node.js 22.13 ou superior. Não é necessário `npm install`.

1. Copie `.env.example` para `.env`.
2. Defina localmente `ADMIN_PASSWORD` com uma senha própria de pelo menos 12 caracteres. O `.env` é ignorado pelo Git.
3. Execute `npm run banco` para criar ou migrar o SQLite. A conta inicial será `adm`; a variável `ADMIN_PASSWORD` só é usada se nenhuma conta existir.
4. Execute `npm start` e abra <http://127.0.0.1:3001>.
5. Execute `npm test` para rodar a suíte automatizada em bancos temporários.

Não reutilize a senha de produção em avaliações locais. Para recuperar uma conta local, execute `npm run admin:recuperar -- recuperar-senha adm` em um terminal interativo. A senha nova é lida sem eco, atualizada com scrypt e invalida sessões anteriores.

## Modelo IAM/RBAC

O login não possui cadastro público. Senhas são derivadas com scrypt e salt aleatório; sessões aleatórias e tokens CSRF são armazenados no banco somente como hashes. O navegador usa cookie HttpOnly para sessão, SameSite Strict e Secure em produção. Há expiração absoluta e por inatividade, rotação no login, limitação de tentativas e invalidação no logout ou na desativação.

Os perfis iniciais são Administrador, Gerente, Vendedor, Estoquista, Faturista, Logística e Consulta. As concessões iniciais seguem menor privilégio e são inseridas sem sobrescrever personalizações. Uma negação individual prevalece sobre o perfil. A interface administrativa oferece usuários, status, redefinição de senha temporária, perfis, clonagem independente, matriz de permissões, filiais e auditoria. A última conta do perfil Administrador e as permissões desse perfil são protegidas.

Rotinas cadastradas representam apenas módulos existentes: 202 fornecedores, 203 produtos, 302 clientes, 316 pedidos, 336 alteração de pedidos, 523 planos, 528 usuários, 529 catálogo, 530 permissões, 901 cargas, 1122 ajustes, 1301 recebimentos, 1402 faturamento de carga, 1406 faturamento por pedido, 131 escopo de dados e 700 relatórios.

Escopos de filial são aplicados às consultas, detalhes, criação e alteração de pedidos. Usuários sem filial atribuída não consultam pedidos; o administrador sem atribuição explícita tem escopo geral. Consulta de custo e valores financeiros exige permissão separada. Os endpoints também verificam autorização no servidor; ocultar menus não é considerado controle de segurança.

## Rotinas comerciais

| Rotina | Módulo | Funcionalidade |
|---|---|---|
| 1122 | Ajuste de estoque | Entrada/saída justificada, sem consumir saldo reservado |
| 202 | Fornecedores | CRUD e detalhes; dependências bloqueiam exclusão |
| 203 | Produtos | CRUD e detalhes; saldo muda por movimentação |
| 302 | Clientes | CRUD, detalhes e inativação; histórico bloqueia exclusão |
| 316 | Digitação de pedido | Múltiplos itens e cálculo de preços no servidor |
| 336 | Alteração de pedido | Edição de rascunhos/pendentes, reservas e transições validadas |
| 523 | Planos de pagamento | CRUD, detalhes e dependências |
| 901 | Montagem de carga | Separação, conferência, cancelamento e faturamento |
| 1301 | Recebimento | Confirmação transacional e entrada de estoque |
| 1402 | Faturamento de carga | Fatura carga conferida |
| 1406 | Faturamento por pedido | Fatura pedido liberado sem carga ativa |

Rascunhos não reservam estoque; confirmação reserva; cancelamento libera; faturamento baixa o estoque físico e a reserva na mesma transação. Os descontos são percentuais inteiros limitados a 50% por item. O comprovante é acadêmico, sem valor fiscal ou integração SEFAZ.

## API

Todas as rotas comerciais sob `/api` exigem sessão. Escritas também exigem `X-CSRF-Token` correspondente ao cookie de CSRF.

- Autenticação: `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout`, `POST /api/auth/senha`.
- Administração: `/api/admin/usuarios`, `/api/admin/perfis`, `/api/admin/catalogo`, `/api/admin/permissoes`, `/api/admin/auditoria`.
- Cadastros e estoque: `/api/produtos`, `/api/clientes`, `/api/fornecedores`, `/api/planos-pagamento`, `/api/movimentacoes`, `/api/estoque/ajustes`.
- Vendas e logística: `/api/pedidos`, `/api/recebimentos`, `/api/cargas`, `/api/faturamentos`.
- Relatórios: `GET /api/relatorio` e `GET /api/dashboard`, com filtros de período `inicio` e `fim`.
- Opções autorizadas por rotina: `GET /api/opcoes/:rotina`, com campos mínimos para seletores operacionais sem liberar outro módulo inteiro.

Listagens compatíveis aceitam `pagina` e `limite` (máximo 100) e retornam `{itens, total}`. Detalhes são consultados pela rota `GET /:id`. A API responde 401 sem sessão, 403 sem permissão, 400 para entrada inválida, 404 para registro fora do escopo ou inexistente e 409 para conflito de regra/dependência.

## Testes e status desta revisão

Executado `npm test`: **22 aprovados, 0 falhos**. A suíte cobre login, senha inválida, CSRF, troca de senha, RBAC, último administrador, escopo por filial, opções mínimas por rotina, proteção de custos, CRUD comercial, migração, persistência, reservas, recebimentos, cargas, faturamento e a permissão separada para confirmar pedidos durante a criação. Os bancos usados pelos testes são temporários.

No Chrome local, foram validados administrador e vendedor, troca obrigatória de senha, bloqueio administrativo, todas as rotas, CRUD de cliente, criação pela 316, edição pela 336, logout, skip link e gaveta móvel. Foram geradas 45 capturas antes e 45 depois em 1920×1080, 1366×768, 1024×768, 768×1024 e 390×844; consulte [evidências do redesign](docs/evidencias/README.md).

Os **22 testes também passaram na VPS** com Node.js 22.22.1 e banco temporário gravável, sem tocar no banco persistente. No domínio publicado foram validados o novo login, dashboard, rotinas 316, 336, 302, 1122 e 530, cookies seguros, CSRF, bloqueio de arquivos privados e logout, sem erros JavaScript.

## Segurança e implantação

Publicado em **<https://minierp.tiago.lat>** em 29/11/2026; a release do redesign corresponde ao commit `6bc75be`. O serviço systemd `minierp` executa Node.js 22.22.1 como usuário dedicado, escutando em `127.0.0.1:3001`. O Nginx atende HTTPS com certificado Let's Encrypt válido até 27/02/2027. O banco persistente fica em `/var/lib/minierp`. A configuração do portfólio, UFW e Fail2ban foi comparada ao backup e preservada. A senha administrativa foi usada apenas no bootstrap e removida do arquivo de ambiente; nenhuma credencial está no Git.

Consulte [IAM e RBAC](docs/IAM.md), [Segurança](docs/SEGURANCA.md) e [Deploy e rollback](docs/DEPLOY.md) para manutenção, caminhos, backups e recuperação. A aplicação local continua independente da VPS.

## Limitações

É um ERP acadêmico: não emite documentos fiscais, integra pagamentos, transportadoras ou SEFAZ, e não atribui pedidos a vendedores individuais. O escopo de vendas usa as filiais existentes. Listagens comerciais têm controles visuais de filtro, ordenação e página; integrações fiscais e rastreamento externo continuam fora do escopo.

## Sistema visual

A direção “Mesa operacional” usa marinho na navegação, azul nas ações, superfícies brancas e fundo cinza frio. O contrato de tokens e componentes está em [DESIGN.md](DESIGN.md); a decisão e a auditoria inicial estão em `.impeccable/` e `DESIGN-IS-2026-11-29/`. Foram aplicadas as skills `learn-codebase`, `design-is`, `impeccable`, `modern-web-design` e `web-design-guidelines` do repositório informado na especificação.

## Uso de IA

Este ciclo teve apoio de ChatGPT/Codex para leitura, implementação, revisão, documentação e testes. A etapa anterior do README registra Claude como apoio de revisão. Não há evidência nesta etapa sobre uso de Gemini/Antigravity; o grupo deve preencher essa declaração somente se ocorreu. Os integrantes devem revisar e compreender o código antes da entrega.

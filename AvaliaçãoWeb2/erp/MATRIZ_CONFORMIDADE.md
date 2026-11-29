# Matriz de conformidade acadêmica e IAM

Esta matriz registra o estado observado na branch `erp-winthor`. O PDF original do professor não está presente no repositório; os requisitos acadêmicos listados são os que já estavam documentados no projeto e não substituem a conferência do PDF pelo grupo.

## Requisitos comerciais e acadêmicos

| Requisito | Estado | Evidência |
|---|---|---|
| Node.js, API REST, Fetch e SQLite | Atendido | `servidor.js`, módulos em `public/js`, `banco.js` |
| Dez ou mais registros de demonstração | Atendido | scripts de dados existentes e migração aditiva |
| CRUD e detalhes por ID de produtos e cadastros | Atendido | módulos comerciais e rotas `GET/:id` |
| Pedido rotina 316 com cabeçalho, itens e totais | Atendido | `public/js/modulos/pedidos.js`, cálculo definitivo em `pedidos.js` |
| Pedido rotina 336 com edição, reservas e estados | Atendido | editor dedicado, regras transacionais e testes de navegador/API |
| Relatórios com filtros e agregação SQL | Atendido | filtros visuais e `operacoes.relatorio` no servidor |
| Detalhes, edição e exclusão pela interface | Atendido | componentes compartilhados e rotas `GET/:id`, `PUT` e `DELETE` |
| Listagens com busca, filtros, ordenação e página | Atendido | `listagem` compartilhada e consultas paginadas no servidor |
| Interface responsiva e feedback | Atendido | cinco breakpoints capturados, diálogos, avisos e estados de carregamento/erro |
| Login separado e uma rotina por tela | Atendido | `/login`, shell, hash router e módulos carregados sob demanda |
| Acessibilidade de teclado | Atendido | skip link preserva rota, foco visível, labels, gaveta inerte fechada e reduced motion |
| Autenticação sem cadastro público | Implementado | login, sessão persistida, logout e troca de senha |
| Senhas e tokens protegidos | Implementado | scrypt/salt e hashes de token em `auth.js` |
| CSRF, expiração e limitação de login | Implementado | cookies, token CSRF, expiração de sessão e limitador por conta/origem |
| Perfis RBAC iniciais | Implementado | migração 3 e `banco/migracao_v3.sql` |
| Rotinas 528, 529, 530 e 131 | Implementado | administração, catálogo real, matriz e escopo de dados |
| Auditoria não editável pela aplicação | Implementado | tabela e consulta filtrada; não há rota de edição/exclusão |
| Escopo por filial em pedidos | Implementado | consultas e verificações de detalhe/criação/alteração |
| Proteção de custo e valores financeiros | Implementado | permissões distintas e mascaramento de campos sem acesso |
| README, design, IAM, segurança e deploy | Atendido | `README.md`, `DESIGN.md` e `docs/` |
| Evidências visuais antes/depois | Atendido | 90 capturas em `docs/evidencias`, sem credenciais de produção |

## Testes e validações executadas

- `npm test` no Windows com Node.js 26.13.1 e na VPS com Node.js 22.22.1: **22 passaram, 0 falharam** em bancos temporários. Inclui regressão comercial, opções mínimas por rotina, migração legada, login, senha temporária, CSRF, RBAC, último administrador, filiais, custo, clonagem, negação individual, expiração, logout e persistência.
- `node --check` e `git diff --check`: executados sem erros.
- Chrome local: todas as rotas, administrador, vendedor, troca obrigatória, bloqueio administrativo, CRUD de cliente, pedido 316/336, skip link, gaveta móvel e logout validados. Foram geradas 45 capturas posteriores sem rolagem horizontal do documento.
- Chrome em `https://minierp.tiago.lat`: HTTPS, login separado, dashboard redesenhado, rotinas 316, 336, 302, 1122 e 530, sessão segura, CSRF, arquivos privados e logout validados, sem erros JavaScript.
- Migrações até a versão 4 aplicadas na produção; integridade SQLite `ok`, sem violações de chaves estrangeiras.
- Deploy do commit `6bc75be` em 29/11/2026: systemd ativo/habilitado, usuário dedicado, Nginx validado, certificado até 27/02/2027, timer de renovação ativo e Node somente em `127.0.0.1:3001`.
- Portfólio HTTPS 200; configuração do portfólio, regras UFW e estado Fail2ban comparados ao backup e preservados.
- Simulação `certbot renew --cert-name minierp.tiago.lat --dry-run --non-interactive`: concluída com sucesso.

## Pendências

- Conferir o PDF do professor; ele não foi encontrado no projeto fornecido.
- Confirmar com o grupo a declaração de uso de Gemini/Antigravity se aplicável.
- O painel Cloudflare não foi alterado. O proprietário pode ativar o proxy e configurar SSL/TLS Full (strict), pois a origem já tem certificado válido.
- Não há associação de pedido ao usuário vendedor; o controle de dados implementado usa filiais.

# Matriz de conformidade acadêmica e IAM

Esta matriz registra o estado observado na branch `erp-winthor`. O PDF original do professor não está presente no repositório; os requisitos acadêmicos listados são os que já estavam documentados no projeto e não substituem a conferência do PDF pelo grupo.

## Requisitos comerciais e acadêmicos

| Requisito | Estado | Evidência |
|---|---|---|
| Node.js, API REST, Fetch e SQLite | Atendido | `servidor.js`, `public/app.js`, `banco.js` |
| Dez ou mais registros de demonstração | Atendido | scripts de dados existentes e migração aditiva |
| CRUD e detalhes por ID de produtos e cadastros | Atendido | módulos comerciais e rotas `GET/:id` |
| Pedido rotina 336 com reservas e estados | Atendido | `pedidos.js`, testes transacionais |
| Relatórios com filtros e agregação SQL | Atendido | `operacoes.relatorio` |
| Interface responsiva e feedback | Atendido | HTML/CSS/JS existentes |
| Autenticação sem cadastro público | Implementado | login, sessão persistida, logout e troca de senha |
| Senhas e tokens protegidos | Implementado | scrypt/salt e hashes de token em `auth.js` |
| CSRF, expiração e limitação de login | Implementado | cookies, token CSRF, expiração de sessão e limitador por conta/origem |
| Perfis RBAC iniciais | Implementado | migração 3 e `banco/migracao_v3.sql` |
| Rotinas 528, 529, 530 e 131 | Implementado | administração, catálogo real, matriz e escopo de dados |
| Auditoria não editável pela aplicação | Implementado | tabela e consulta filtrada; não há rota de edição/exclusão |
| Escopo por filial em pedidos | Implementado | consultas e verificações de detalhe/criação/alteração |
| Proteção de custo e valores financeiros | Implementado | permissões distintas e mascaramento de campos sem acesso |
| README e documentação de IAM/segurança/deploy | Atendido | `README.md` e `docs/` |

## Testes e validações executadas

- `npm test` no Windows com Node.js 26.13.1: **21 passaram, 0 falharam**. A mesma suíte passou na VPS com Node.js 22.22.1, como usuário `minierp` e em bancos temporários. Inclui regressão comercial, migração legada, login, senha temporária, CSRF, RBAC, último administrador, filiais, custo, clonagem, negação individual, expiração, logout e persistência.
- `node --check` e `git diff --check`: executados sem erros.
- Chrome local: administrador, vendedor, troca obrigatória, painel, produtos, logout e bloqueio administrativo validados.
- Chrome em `https://minierp.tiago.lat`: HTTPS, login administrativo, painel, sessão segura, CSRF, arquivos privados, reinício com persistência e logout validados, sem erros JavaScript.
- Migrações até a versão 4 aplicadas na produção; integridade SQLite `ok`, sem violações de chaves estrangeiras.
- Deploy em 29/11/2026: systemd ativo/habilitado, usuário dedicado, Nginx validado, certificado até 27/02/2027, timer de renovação ativo e Node somente em `127.0.0.1:3001`.
- Portfólio HTTPS 200; configuração do portfólio, regras UFW e estado Fail2ban comparados ao backup e preservados.
- Simulação `certbot renew --cert-name minierp.tiago.lat --dry-run --non-interactive`: concluída com sucesso.

## Pendências

- Conferir o PDF do professor; ele não foi encontrado no projeto fornecido.
- Confirmar com o grupo a declaração de uso de Gemini/Antigravity se aplicável.
- O painel Cloudflare não foi alterado. O proprietário pode ativar o proxy e configurar SSL/TLS Full (strict), pois a origem já tem certificado válido.
- A interface ainda não oferece controles de paginação; a API suporta os parâmetros. Não há associação de pedido ao usuário vendedor; o controle de dados implementado usa filiais.

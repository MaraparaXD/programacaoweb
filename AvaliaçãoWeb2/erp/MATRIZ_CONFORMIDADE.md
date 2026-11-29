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

- `npm test`: **21 passaram, 0 falharam**, executado com Node.js 26.13.1. Inclui regressão comercial, migração legada, login, senha temporária, CSRF, RBAC, último administrador, escopo por filial, custos, logout e persistência.
- `node --check` on main JavaScript files, including admin.js, pedidos.js, operacoes.js, produtos.js and tests: passed at final review.
- Chrome headless launch was blocked by the environment; visual flows were not confirmed.
- Migração 3: validada pela suíte em banco SQLite temporário; banco de produção não foi migrado.
- Deploy: não executado. SSH por chave foi recusado e a ferramenta bloqueou a tentativa automatizada com senha. Não foram inspecionados host, Nginx, portas, systemd ou certificado.

## Pendências

- Repetir sintaxe e suíte depois das últimas alterações e realizar testes reais no navegador se houver navegador de automação disponível.
- Obter um método de SSH permitido para inspeção e deploy, sem publicar senha ou chave.
- Conferir o PDF do professor; ele não foi encontrado no projeto fornecido.
- Confirmar com o grupo a declaração de uso de Gemini/Antigravity se aplicável.
- Validar DNS, porta 3001, serviços existentes, Nginx, systemd, Certbot, login e persistência na VPS antes de afirmar publicação.

# Estado da entrega

## Implementado

- [x] Preservar os módulos comerciais e migrar o banco sem apagar dados.
- [x] Implementar login, logout, troca obrigatória de senha temporária e recuperação administrativa local.
- [x] Persistir sessões com expiração, cookies HttpOnly/Secure e proteção CSRF.
- [x] Criar os sete perfis iniciais com grants idempotentes e administração central de usuários/perfis.
- [x] Associar rotas a rotinas reais, checar RBAC no servidor e permitir exceções por usuário/perfil.
- [x] Proteger último administrador, rotinas administrativas e dados por filial/custo/relatório.
- [x] Registrar eventos de autenticação, administração e alterações comerciais.
- [x] Criar `.env.example`, ignorar segredos e atualizar README, matriz e documentação.
- [x] Executar testes automatizados: 21 passaram, 0 falharam.

## Pendente

- [x] Final `node --check`, `npm test` and `git diff --check` completed.
- [ ] Browser UI test: Chrome headless launch is blocked by the environment.
- [ ] Obter acesso SSH permitido; chave local foi recusada e a ferramenta bloqueou tentativa automatizada por senha.
- [ ] Inspecionar a VPS antes de qualquer alteração para não afetar portfólio ou outros serviços.
- [ ] Configurar systemd, Nginx e Certbot, depois validar DNS, HTTPS e reinicialização.
- [ ] O deploy ainda não foi realizado.
- [ ] Conferir PDF do professor e completar a declaração de outras ferramentas de IA se aplicável.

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
- [x] Repetir a suíte na VPS com usuário dedicado, Node.js 22.22.1 e bancos temporários: 21 passaram.
- [x] Corrigir e testar no Chrome login, troca obrigatória, perfis administrador/vendedor e logout.
- [x] Acessar a VPS com a chave e o segredo do TXT, sem expor credenciais.
- [x] Inspecionar a VPS e salvar backup antes do deploy.
- [x] Instalar serviço systemd dedicado, proxy Nginx e certificado Let's Encrypt.
- [x] Validar HTTPS público, integridade SQLite, CSRF, sessão e dados após reinício.
- [x] Remover a senha de bootstrap do ambiente e validar novamente o login.
- [x] Comparar configuração do portfólio, UFW e Fail2ban com o backup.
- [x] Simular renovação do certificado com Certbot: sucesso.

## Pendente

- [ ] Configurar o painel Cloudflare com proxy e SSL/TLS Full (strict), se desejado pelo proprietário.
- [ ] Conferir PDF do professor e completar a declaração de outras ferramentas de IA se aplicável.

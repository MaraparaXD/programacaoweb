# Controles de segurança

## Segredos e credenciais

- `.env` e variantes são ignorados pelo Git, com exceção explícita de `.env.example`.
- O arquivo acadêmico `AvaliaçãoWeb2/senhaparalogin.txt` é ignorado na raiz do repositório. Não o adicione manualmente ao Git.
- Bancos, backups e logs também são ignorados pelo projeto ERP.
- `ADMIN_PASSWORD` serve somente para criar o primeiro administrador, se ainda não existir conta. Não é usada para redefinir senha no reinício.
- Hashes de senha usam scrypt e salt individual. Tokens de sessão e CSRF persistem somente como hashes.
- Senhas, tokens, cookies e hashes não são escritos na auditoria.

## Sessão, CSRF e acesso

As alterações exigem sessão válida e token CSRF associado. Cookies usam HttpOnly/SameSite Strict e Secure em produção. O servidor escuta em `127.0.0.1`. Na VPS, `TRUST_PROXY=loopback` aceita `X-Real-IP` somente de conexões locais e após validar o endereço. O Nginx sobrescreve esse cabeçalho e `X-Forwarded-For`; clientes não podem enviar uma origem arbitrária ao aplicativo. Sem essa configuração, a origem é o endereço da conexão direta.

O servidor exige autorização por módulo/operação em `acesso.js`, valida IDs e aplica escopo de filial em listagem, detalhe, criação, alteração e ações de pedido. Produtos sem permissão de custo não retornam `custo_centavos`, e relatórios sem permissão financeira omitem valores monetários. A interface também esconde a entrada administrativa conforme permissões, mas a API permanece a autoridade final.

Entradas JSON são limitadas a 64 KiB e SQL usa parâmetros. Respostas incluem CSP, `X-Content-Type-Options`, `X-Frame-Options` e `Referrer-Policy`. Arquivos públicos são uma lista explícita de HTML/CSS/JS; banco e código do servidor não são expostos por rotas estáticas. Erros 500 não retornam stack trace ao cliente.

## Auditoria

O SQLite mantém eventos de login, falhas, logout, alterações de contas/perfis/permissões, sessões revogadas e escritas comerciais. A tela permite filtrar eventos e só oferece consulta. Dados sensíveis não são registrados. A retenção não tem política de expurgo automático nesta versão.

## Pontos ainda limitados

- O limitador de login é em memória do processo; não há bloqueio distribuído entre múltiplas instâncias. O desenho de deploy mantém uma instância.
- Não há associação de pedido a um usuário vendedor; o escopo de registros de venda disponível é por filial.
- O modelo não divide estoque de produto por filial; estoque físico é global.
- MFA, integração SSO, recuperação remota, alertas e gestão central de chaves não fazem parte desta entrega.
- Os testes automatizados cobrem os controles citados, mas não substituem uma revisão externa de segurança.

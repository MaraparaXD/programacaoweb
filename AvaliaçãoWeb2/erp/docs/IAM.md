# Identidade e autorização

## Fluxo de autenticação

O login é `POST /api/auth/login`. Credenciais inválidas retornam mensagem genérica; tentativas são limitadas por conta e origem. O aplicativo não usa `X-Forwarded-For`. Com `TRUST_PROXY=loopback`, aceita `X-Real-IP` válido somente do Nginx local, que sobrescreve o cabeçalho. Sem essa configuração, usa o endereço da conexão direta.

Senhas usam `node:crypto.scrypt` com salt aleatório de 16 bytes. O banco guarda hash e salt, nunca a senha. O administrador `adm` é criado apenas quando a tabela de usuários está vazia, usando `ADMIN_USERNAME` e `ADMIN_PASSWORD`. A senha precisa ter ao menos 12 caracteres. Depois do bootstrap, remova `ADMIN_PASSWORD` do arquivo de ambiente; reinícios não redefinem a senha.

O token de sessão é aleatório, enviado em cookie HttpOnly e salvo no SQLite apenas como SHA-256. O cookie usa `SameSite=Strict`, `Path=/` e `Secure` em produção. O token CSRF é separado, salvo como hash na sessão e exigido no cabeçalho `X-CSRF-Token` em toda alteração. Sessões expiram após o prazo absoluto ou de inatividade configurado em `SESSION_TTL_MINUTES`; um novo login rotaciona e revoga as sessões anteriores do mesmo usuário. Logout, desativação e alterações de perfil/permissão revogam sessões.

Contas criadas pelo administrador recebem senha aleatória temporária devolvida uma vez pela interface e precisam alterá-la no primeiro acesso. Não existe cadastro público.

## Recuperação administrativa local

Na máquina local do proprietário, abra o terminal na pasta `AvaliaçãoWeb2/erp` e execute:

```text
npm run admin:recuperar -- recuperar-senha adm
```

O comando pede a senha nova duas vezes sem mostrá-la, atualiza o hash e revoga sessões dentro de uma transação. O comando deve ser executado no host que contém o SQLite correto; em servidor remoto, use acesso administrativo local e siga o procedimento documentado de manutenção, sem expor senha em logs ou argumentos.

## Perfis iniciais

Concessões são inseridas com `INSERT OR IGNORE`; reinicializar não sobrescreve personalizações existentes. A negação individual explícita prevalece sobre o perfil. A matriz editada pelo administrador revoga sessões para que a próxima autorização use o estado novo.

| Perfil | Acesso inicial |
|---|---|
| Administrador | Todas as ações e rotinas ativas; protegido contra desativação e perda da matriz administrativa |
| Gerente | Rotinas operacionais, transições e relatórios financeiros; sem administração de contas/permissões |
| Vendedor | Consulta/cadastro/edição de clientes, pedidos, produtos, planos e relatórios sem valores financeiros |
| Estoquista | Produtos, ajustes, recebimentos, cargas e consulta de relatórios |
| Faturista | Consulta e faturamento em pedidos/cargas |
| Logística | Consulta de produtos, separação e conferência de cargas |
| Consulta | Ações de consulta apenas, exceto rotinas administrativas sensíveis |

A permissão de custo é separada (`131/consultar_custos`), assim como valores financeiros (`700/consultar_financeiro`). Administradores podem conceder permissões individuais e por perfil na rotina 530.

## Rotinas e autorização central

`acesso.contextoDaRota` classifica método, módulo e ação. `acesso.autorizar` associa a classificação a um código de rotina real e consulta `auth.verificarPermissao` antes do roteador comercial. Ações de sistema não criam rotas automaticamente: a lista no banco não substitui handlers implementados.

Rotinas: 202 fornecedores; 203 produtos; 302 clientes; 316 pedido; 336 edição/transições do pedido; 523 planos; 528 usuários/auditoria; 529 catálogo; 530 perfis e permissões; 901 cargas; 1122 estoque; 1301 recebimentos; 1402 faturamento de carga; 1406 faturamento de pedido; 131 escopo; 700 relatórios.

As rotas administrativas principais são:

- `GET/POST /api/admin/usuarios`, `PUT /api/admin/usuarios/:id`, `POST /:id/senha`, `DELETE /:id/sessoes` e consultas de permissões/filiais.
- `GET/POST /api/admin/perfis`, `PUT/DELETE /:id` e `POST /:id/clonar`.
- `GET /api/admin/catalogo`.
- `GET /api/admin/perfis/:id/permissoes` e `GET /api/admin/usuarios/:id/permissoes`.
- `PUT /api/admin/permissoes/perfil/:id` e `PUT /api/admin/permissoes/usuario/:id`.
- `GET /api/admin/auditoria` com filtros por usuário, operação, resultado e período.

Usuários não administradores só consultam pedidos das filiais atribuídas. Uma atribuição vazia significa nenhum pedido, salvo o administrador principal que, sem seleção explícita, mantém visão global. O relatório comercial recebe a lista de filiais na agregação SQL. A aplicação não tem filial no cadastro de produtos, portanto o saldo físico é global.

## Banco de dados

A migração 3 cria `usuarios`, `perfis`, `rotinas`, `permissoes`, `perfil_permissoes`, `usuario_permissoes`, `usuario_filiais`, `sessoes` e `auditoria`, com chaves estrangeiras, unicidade e índices. O controle de escopo usa `usuario_filiais`; alterações da matriz RBAC são transacionais.

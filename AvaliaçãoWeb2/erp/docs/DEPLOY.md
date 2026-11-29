# Deploy e rollback

## Estado em 29/11/2026

Publicado em <https://minierp.tiago.lat>. A conexão SSH usou a chave local criptografada e o segredo do arquivo de acesso, sem imprimir valores ou incluir segredos no repositório. O serviço executa o redesign do commit `6bc75be`; a release `348aa0e` foi preservada para rollback.

| Item | Configuração verificada |
|---|---|
| Sistema | Ubuntu 26.04.1 LTS |
| Node.js | 22.22.1, instalado pelo repositório Ubuntu, sem atualização global do sistema |
| Código | `/opt/minierp/releases/6bc75be`, link `/opt/minierp/current`; anterior `/opt/minierp/releases/348aa0e` |
| Serviço | `/etc/systemd/system/minierp.service`, ativo e habilitado |
| Usuário | `minierp:minierp`, sem shell de login |
| Banco | `/var/lib/minierp/erp.sqlite`, proprietário `minierp`, modo 0600; diretório 0700 |
| Ambiente | `/etc/minierp/minierp.env`, proprietário root, modo 0600 |
| Rede do Node | `127.0.0.1:3001`, sem abertura pública |
| Nginx | site dedicado `/etc/nginx/sites-available/minierp.tiago.lat` e link em `sites-enabled` |
| Certificado | Let's Encrypt, válido até 27/02/2027; `certbot.timer` ativo |
| Backup anterior ao redesign | `/var/backups/minierp/20261129T224756Z`, diretório root 0700 |

O backup inicial `/var/backups/minierp/20261129T215935Z` preserva Nginx, lista de serviços e estados de UFW/Fail2ban, além do snapshot pós-bootstrap. Antes do redesign, `/var/backups/minierp/20261129T224756Z` recebeu cópia consistente do banco com o serviço parado, ambiente, unidade systemd, site Nginx e identificação da release anterior. O certificado e o banco não são arquivos do Git.

A configuração `tiago.lat` foi comparada byte a byte com o backup e permaneceu idêntica. O portfólio continuou retornando HTTPS 200. Regras UFW e estado Fail2ban também foram comparados e preservados.

## Serviço e ambiente

A unidade instalada corresponde a [deploy/minierp.service](../deploy/minierp.service). Executa `/usr/bin/node /opt/minierp/current/servidor.js` como `minierp`, com `NoNewPrivileges`, `PrivateTmp`, sistema de arquivos protegido e escrita restrita a `/var/lib/minierp`.

O arquivo protegido de ambiente contém:

```dotenv
ADMIN_USERNAME=adm
NODE_ENV=production
PORT=3001
HOST=127.0.0.1
SESSION_TTL_MINUTES=480
TRUST_PROXY=loopback
ERP_BANCO=/var/lib/minierp/erp.sqlite
```

`ADMIN_PASSWORD` foi fornecida somente no primeiro bootstrap a partir do arquivo local do proprietário e removida do ambiente e da área temporária após a criação da conta. O serviço foi reiniciado e o login voltou a ser validado, confirmando que reinícios não redefinem a senha.

Para recuperar uma conta pela administração local da VPS, use um terminal interativo:

```sh
sudo -u minierp env ERP_BANCO=/var/lib/minierp/erp.sqlite \
  /usr/bin/node /opt/minierp/current/admin.js recuperar-senha adm
```

A senha nova é solicitada sem eco e as sessões existentes são revogadas. O comando não precisa do npm na VPS.

## Nginx, HTTPS e Cloudflare

A configuração final corresponde a [deploy/minierp.nginx.conf](../deploy/minierp.nginx.conf). O host HTTP redireciona para HTTPS, mantendo a validação ACME em `/var/lib/minierp-acme`. O proxy HTTPS aponta para o Node local e sobrescreve os cabeçalhos de origem. `nginx -t` passou antes de cada reload.

O certificado foi emitido com Certbot no modo webroot. A renovação automática usa `certbot.timer`; o hook `/etc/letsencrypt/renewal-hooks/deploy/minierp` valida e recarrega o Nginx após renovar o certificado desse domínio. O arquivo equivalente está em [deploy/renovar-certificado.sh](../deploy/renovar-certificado.sh).

Foi executado `certbot renew --cert-name minierp.tiago.lat --dry-run --non-interactive`: a simulação de renovação terminou com sucesso. O certificado de produção permaneceu válido até 27/02/2027.

O DNS A foi confirmado apontando para a VPS. O certificado HTTPS foi validado diretamente na origem e por um navegador externo. O painel Cloudflare não foi acessado: o proprietário pode ativar o proxy e selecionar SSL/TLS **Full (strict)**. O certificado válido na origem já permite esse modo.

## Validações realizadas

- `node --test` no usuário de serviço e em banco temporário gravável: 22 aprovados, 0 falhos, com Node.js 22.22.1.
- SQLite: `PRAGMA integrity_check=ok`, nenhuma violação de chave estrangeira e `user_version=4`.
- Banco novo: 16 produtos, 6 clientes, 5 pedidos de demonstração, 1 administrador e 7 perfis.
- HTTPS externo 200; login independente, dashboard novo, rotinas 316, 336, 302, 1122 e 530 e logout no Chrome.
- Cookie de sessão Secure/HttpOnly/SameSite Strict; escrita sem CSRF retornou 403; API anônima retornou 401.
- `.env`, SQLite, código do servidor e caminho de backup retornaram 404.
- Reinício de `minierp.service`: sessão e dados persistiram; logout invalidou o acesso no servidor.
- Serviço ativo/habilitado; Nginx e timer Certbot ativos; porta 3001 somente em loopback.

Os testes de perfis vendedor/administrador foram realizados no Chrome com banco temporário local. A produção foi validada com a conta administrativa existente, sem criar contas de teste ou registros comerciais nela. O arquivo de ambiente continuou sem `ADMIN_PASSWORD`.

## Próximas atualizações

1. Verifique `git status`, testes e arquivos da release. Exporte somente arquivos rastreados da pasta ERP; não envie bancos, `.env`, segredos ou backups.
2. Crie nova pasta em `/opt/minierp/releases/<commit>` e mantenha o código com proprietário root e leitura para o serviço.
3. Faça backup consistente do banco com a API SQLite e copie a configuração dedicada antes de uma migração. Não substitua o banco por dados locais.
4. Execute os testes da release com banco temporário como `minierp`; preserve o arquivo `/etc/minierp/minierp.env`.
5. Aponte o link `current` para a nova release, reinicie somente `minierp` e valide login, dados e integridade.
6. Alterações de Nginx exigem `nginx -t` antes do reload. Não modifique configurações dos demais sites, firewall, Fail2ban ou SSH.

## Rollback

Para uma atualização futura, pare `minierp`, reapresente o link `current` à release anterior e reinicie o serviço. Restaure um backup de banco somente se a migração for incompatível e após preservar uma cópia do banco atual; restaurar o snapshot inicial elimina operações posteriores.

Como esta foi a primeira publicação, o rollback desta instalação consiste em retirar apenas o host novo e parar o serviço:

```sh
sudo systemctl disable --now minierp.service
sudo unlink /etc/nginx/sites-enabled/minierp.tiago.lat
sudo nginx -t && sudo systemctl reload nginx
```

Mantenha os dados, certificado, código e backups para recuperação. Não restaure globalmente `/etc/nginx` por cima de alterações posteriores de outros sites. Não foi necessário executar rollback durante esta publicação.

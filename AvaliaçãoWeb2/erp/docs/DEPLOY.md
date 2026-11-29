# Deploy e rollback

## Estado real desta entrega

**Deploy não realizado.** Ainda não houve inspeção remota de SO, processos, portas, Nginx, UFW, Fail2ban, espaço em disco ou serviços já instalados. A chave SSH local foi recusada e a tentativa automatizada com a senha do arquivo de acesso foi bloqueada pela ferramenta. Portanto, não foi alterado nenhum serviço da VPS; DNS, HTTPS, systemd e disponibilidade em `minierp.tiago.lat` não foram confirmados.

O diretório `/opt/minierp`, banco `/var/lib/minierp`, usuário `minierp`, serviço systemd e configuração Nginx abaixo são a preparação proposta, não instalações já existentes.

## Pré-verificações obrigatórias

Depois de obter acesso SSH autorizado, inspecione o host antes de escrever arquivos:

```sh
id
hostnamectl
node --version
df -h /
ss -ltnp
systemctl --type=service --state=running
systemctl status nginx
nginx -T
ufw status verbose
fail2ban-client status
getent ahosts minierp.tiago.lat
```

Revise a saída completa do Nginx localmente, pois configurações podem conter caminhos ou valores internos. Confirme que a porta 3001 não está em uso e que o endereço DNS aponta para esta VPS antes de continuar. Não altere regras globais de firewall nem serviços do portfólio.

## Instalação proposta

1. Salve uma cópia da configuração Nginx atual, lista de unidades, links de sites, banco e diretório de releases, se já existirem. Armazene backups fora do diretório público e valide que podem ser lidos.
2. Crie usuário/grupo de sistema sem shell de login `minierp`; prepare `/opt/minierp/releases`, `/opt/minierp/current`, `/etc/minierp` e `/var/lib/minierp`. O banco deve pertencer ao usuário do serviço.
3. Copie somente o código rastreado do branch de entrega para uma nova release. Não copie `.env`, `senhaparalogin.txt`, bancos locais, logs ou backups.
4. Crie `/etc/minierp/minierp.env` com proprietário `root:root` e modo `0600`. Defina `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=3001`, `ERP_BANCO=/var/lib/minierp/erp.sqlite` e `SESSION_TTL_MINUTES=480`. Durante o primeiro bootstrap configure `ADMIN_USERNAME=adm` e insira localmente a senha administrativa. Não inclua a senha em comandos ou logs. Depois de inicializar e confirmar a conta, remova `ADMIN_PASSWORD` desse arquivo.
5. Execute a migração como o usuário de serviço, com permissão de escrita somente em `/var/lib/minierp`. Confirme `PRAGMA user_version=3`, `PRAGMA integrity_check` e contagem de dados comerciais antes de habilitar tráfego.
6. Aponte `/opt/minierp/current` para a release validada e instale uma unidade systemd dedicada:

```ini
[Unit]
Description=Mini ERP acadêmico
After=network.target

[Service]
Type=simple
User=minierp
Group=minierp
WorkingDirectory=/opt/minierp/current
EnvironmentFile=/etc/minierp/minierp.env
ExecStart=/usr/bin/node /opt/minierp/current/servidor.js
Restart=on-failure
RestartSec=3
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/minierp

[Install]
WantedBy=multi-user.target
```

7. Configure um arquivo Nginx exclusivo para `minierp.tiago.lat`, sem substituir arquivos existentes. Antes de recarregar, `nginx -t` deve passar:

```nginx
server {
    listen 80;
    server_name minierp.tiago.lat;
    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

8. Valide `nginx -t`; só então faça reload do Nginx. Não exponha a porta 3001 no firewall. Emita o certificado com Certbot apenas depois de confirmar DNS e a acessibilidade HTTP na origem. Teste HTTPS na origem. No Cloudflare, depois, ative o proxy e selecione SSL/TLS **Full (strict)**.

## Verificação pós-deploy

Confirmar status e logs do serviço sem imprimir variáveis de ambiente; testar `curl http://127.0.0.1:3001`, DNS, certificado HTTPS, login, logout, permissões de perfis diferentes, `PRAGMA integrity_check`, persistência e reinício do serviço. Não marcar qualquer item como aprovado antes de executá-lo.

## Rollback

1. Remova o tráfego do novo host se já estiver publicado; mantenha os demais virtual hosts ativos.
2. Pare somente `minierp.service`.
3. Reaponte `/opt/minierp/current` à release anterior e restaure apenas o arquivo Nginx de `minierp.tiago.lat`, caso este deploy o tenha criado ou alterado. Não restaure arquivos globais do Nginx por cima das configurações posteriores.
4. Se uma migração precisar de reversão, pare o serviço e restaure a cópia íntegra do banco anterior; não remova a base atual antes de confirmar a cópia. A migração é aditiva e o código legado deve continuar legível por backup.
5. Execute `nginx -t` antes do reload, inicie a versão anterior e verifique os outros sites e serviços.

Os passos acima são um runbook. Como não houve acesso remoto aprovado, nenhum backup ou rollback foi executado nesta entrega.

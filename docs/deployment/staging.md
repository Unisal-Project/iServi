# Homologação do iServi

Para testar o iServi, suba a aplicação localmente e abra um **Quick Tunnel**. O Cloudflare imprime uma URL HTTPS temporária que encaminha as requisições ao Nginx em `http://127.0.0.1:8080`. O Nginx serve o frontend e encaminha `/api/v1/` e `/uploads/` ao backend. Esse fluxo dispensa token de conector, domínio próprio e configuração de DNS. [Quick Tunnels na Cloudflare](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)

| Ambiente | Configuração | Uso |
|---|---|---|
| Desenvolvimento | `docker-compose.yml` | Vite e backend com recarga de código. |
| Testes | `docker-compose.test.yml` | MariaDB temporário em `127.0.0.1:3308`. |
| Staging | Compose de produção com `docker-compose.staging.yml` | Dados, credenciais e rede próprios para homologação. |
| Produção | `docker-compose.production.yml` | Publicação com a seção `PRODUCTION_*` do `.env`. Veja o [guia de produção](production.md). |

## Preparar o host compartilhado

Use um host que possa permanecer ligado, com Docker Engine, Docker Compose com suporte a `!override` (2.24.4 ou posterior), Node.js com npm, OpenSSL e curl. Reserve a porta TCP 8080 no loopback e permita a saída TCP/UDP na porta 7844 para a Cloudflare. Os demais desenvolvedores usam a URL compartilhada.

Na raiz do repositório, prepare o arquivo privado e preencha a seção `STAGING_*`.

```bash
cp -n .env.example .env
chmod 600 .env
```

Em instalações novas, gere senhas independentes com `openssl rand -hex 32` para `STAGING_MARIADB_ROOT_PASSWORD` e `STAGING_MARIADB_PASSWORD`. Use `openssl rand -base64 48` para `STAGING_JWT_SECRET`. Em `STAGING_DATABASE_URL`, use `mysql://iservi:<senha-codificada>@database:3306/iservi` com a senha de `STAGING_MARIADB_PASSWORD`. Para volumes existentes, mantenha as credenciais já cadastradas no banco.

## Testar com a URL temporária do Cloudflare

1. No primeiro uso, defina `STAGING_FRONTEND_URL=http://127.0.0.1:8080` no `.env`. Suba a homologação e confira que a API local responde com `{"status":"ok"}`:

   ```bash
   npm run staging:config
   npm run staging:build
   npm run staging:up
   curl -fsS http://127.0.0.1:8080/api/v1/health
   ```

2. No host do Docker, abra o túnel e deixe esse terminal em execução durante o teste:

   ```bash
   docker run --rm --network host \
     cloudflare/cloudflared:2026.10.7 \
     tunnel --no-autoupdate --url http://127.0.0.1:8080
   ```

3. Copie a URL HTTPS com final `.trycloudflare.com` exibida pelo `cloudflared`. Em outro terminal, edite o `.env` da raiz. Substitua o valor de `STAGING_FRONTEND_URL` pela URL completa, sem caminho ou barra final. Por exemplo, se o terminal exibisse `https://exemplo.trycloudflare.com`, a linha seria:

   ```dotenv
   STAGING_FRONTEND_URL=https://exemplo.trycloudflare.com
   ```

4. Aplique o novo valor ao backend e reinicie o Nginx para que ele resolva o endereço do container atualizado:

   ```bash
   npm run staging:up
   npm run staging:restart -- nginx
   ```

5. Abra a URL que você copiou. Confira também `/api/v1/health` nesse endereço. Para testar pelo celular, baixe o QR de uma mesa no painel e confirme que ele abre o cardápio na URL desta sessão.

Ao encerrar o comando com **Ctrl+C**, a URL temporária deixa de servir a aplicação. Ao abrir outro Quick Tunnel, repita a atualização do `.env` e baixe novamente os QRs que serão testados. O token da mesa é preservado. Se o backend continuar gerando links para o endereço anterior, verifique se há um `STAGING_FRONTEND_URL` exportado no shell, pois ele tem precedência sobre o arquivo.

## Web Push

Gere um par VAPID exclusivo de staging com `npm exec -- web-push generate-vapid-keys`. Preencha `STAGING_VAPID_PUBLIC_KEY`, `STAGING_VAPID_PRIVATE_KEY` e `STAGING_VAPID_SUBJECT` com o contato no formato `mailto:` ou uma URL HTTPS. Mantenha o mesmo par entre atualizações. Inscrições do navegador são vinculadas à origem. Ao mudar a URL do túnel, habilite as notificações no novo endereço.

Em um volume novo de staging, o Compose monta o incremental de inscrições junto do SQL inicial. Em um volume existente, aplique o SQL incremental idempotente após disponibilizar o banco:

```bash
docker compose -p iservi-staging --env-file .env \
  -f docker-compose.production.yml -f docker-compose.staging.yml \
  exec -T database sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot "$MARIADB_DATABASE" < /docker-entrypoint-initdb.d/002-push-subscriptions.sql'
```

Na URL pública, confirme que `/sw.js` está ativo, abra o atendimento pelo QR e habilite as notificações. Conclua o pagamento em outro dispositivo e confira a notificação com a página em segundo plano.

## Atualizar e encerrar

Para aplicar mudanças no código, execute `npm run staging:build` e `npm run staging:up`. Use `npm run staging:ps` para consultar o estado dos serviços e `npm run staging:logs -- --tail=100 backend nginx` para investigar falhas. O Quick Tunnel escreve seus logs no terminal do `docker run`.

Para finalizar o teste, encerre o túnel com **Ctrl+C** e execute `npm run staging:down` para parar a aplicação preservando os volumes de banco e uploads.

## Opcional: domínio fixo com Named Tunnel

Para manter o mesmo endereço entre sessões, o repositório também oferece um perfil de Compose para um túnel gerenciado.

1. Confirme que `iservi.com.br` está registrado e que a zona está ativa na conta Cloudflare. Se necessário, registre o domínio, adicione a zona à conta e configure no registrador os nameservers indicados pela Cloudflare. Também é possível usar outro hostname de uma zona ativa sob seu controle.
2. No painel Cloudflare, em **Networking → Tunnels**, crie um túnel gerenciado remotamente chamado `iservi-staging`. Na configuração Docker, copie o valor que aparece após `--token` no comando de instalação. Se o túnel já existe, abra-o e copie o token em **Overview → Tunnel token**. O Compose oferece o conector pelo perfil opcional `tunnel`.
3. Acrescente a linha `STAGING_CLOUDFLARE_TUNNEL_TOKEN=<token-do-conector>` ao `.env` privado do host de homologação, substituindo o marcador pelo valor copiado.
4. Em **Routes → Add route → Published application**, publique `staging.iservi.com.br` com serviço HTTP `nginx:80` (URL completa `http://nginx:80`), sem filtro de caminho. Confira o CNAME com proxy para `<UUID>.cfargotunnel.com` na zona DNS e o certificado HTTPS ativo para o hostname. A rota pública expõe a aplicação para quem conhece a URL.
5. Defina `STAGING_FRONTEND_URL` com a origem HTTPS fixa, execute `npm run staging:up`, `npm run staging:restart -- nginx` e `npm run staging:tunnel`. Mantenha o token no `.env` privado. Em caso de rotação no painel, atualize o valor e execute `npm run staging:tunnel` para recriar o conector com a nova configuração.

Se a instância usou as credenciais do exemplo antigo, rotacione o token no painel, atualize as senhas dos usuários no MariaDB existente e ajuste os valores correspondentes no `.env`. Gere um novo `STAGING_JWT_SECRET` e reaplique a configuração do backend. Os usuários precisarão entrar novamente. [Obter e rotacionar o token](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/remote-tunnel-permissions/)

[Configuração oficial do Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/)

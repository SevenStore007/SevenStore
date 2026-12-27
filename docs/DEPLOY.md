# Colocar a loja no ar

Este guia usa um servidor Linux (VPS) com Docker. O `docker-compose.yml` sobe o site, o MySQL, o HTTPS automático e um backup diário.

## 1. O que você precisa

- Um VPS com Ubuntu, 2 GB de memória ou mais.
- Um domínio com dois registros DNS do tipo A, `seudominio.com.br` e `www.seudominio.com.br`, apontando para o IP do servidor.
- Uma conta no Mercado Pago e um serviço de e-mail com SMTP.

## 2. Preparar o servidor

Instale o Docker pelo [guia oficial](https://docs.docker.com/engine/install/ubuntu/). Depois libere só o necessário no firewall:

```bash
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
```

Baixe o projeto (se o repositório for privado, ele pede o seu acesso ao GitHub):

```bash
git clone https://github.com/gabrielrlp/seven7store.git && cd seven7store
```

## 3. Preencher o `.env`

```bash
cp .env.example .env && chmod 600 .env
```

Gere um valor diferente para cada item `APP_KEY`, `SESSION_SECRET`, `DB_PASSWORD` e `DB_ROOT_PASSWORD`:

```bash
openssl rand -hex 32
```

Preencha também:

| Item | Valor |
| --- | --- |
| `DOMINIO` | `seudominio.com.br`, sem `https://` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | Dados do seu serviço de e-mail |
| `MAIL_FROM` | `"Seven Store <contato@seudominio.com.br>"` |
| `MERCADOPAGO_ACCESS_TOKEN` | Passo 5 |
| `MERCADOPAGO_WEBHOOK_SECRET` | Passo 5 |

`NODE_ENV`, `APP_URL`, `TRUST_PROXY`, `DB_HOST`, `DB_PORT` e `STORAGE_DIR` são definidos pelo Compose. Deixe como estão.

Guarde uma cópia do `.env` em um gerenciador de senhas. Sem a `APP_KEY`, a verificação em duas etapas dos funcionários precisa ser refeita.

## 4. Subir

```bash
docker compose up -d --build
```

As tabelas são criadas sozinhas. Confira se tudo está “Up” e se `app` e `db` estão “healthy”:

```bash
docker compose ps
```

Crie o seu acesso ao painel. Depois entre em `https://seudominio.com.br/admin` e ative a verificação em duas etapas.

```bash
docker compose exec app npm run admin:criar
```

## 5. Mercado Pago

O passo a passo completo, com testes, está em [Ligar o Pix e o cartão](PAGAMENTOS.md). Em resumo:

1. Em [Suas integrações](https://www.mercadopago.com.br/developers/panel/app), crie uma aplicação.
2. Copie o **Access Token** para `MERCADOPAGO_ACCESS_TOKEN`. Comece com as credenciais de teste.
3. Em **Webhooks**, cadastre `https://seudominio.com.br/webhooks/mercadopago` com o evento **Pagamentos**. Copie a assinatura secreta para `MERCADOPAGO_WEBHOOK_SECRET`.
4. Cadastre uma chave Pix na sua conta do Mercado Pago. Sem ela, o Pix é recusado.
5. O “sem juros” depende da sua conta: configure lá o parcelamento sem acréscimo no mesmo número de parcelas do painel.
6. Aplique as chaves:

```bash
docker compose up -d
```

7. Faça uma compra de teste com Pix e outra com cartão. Só depois troque para as credenciais de produção.

Sem essas chaves, o site funciona, mas o checkout oferece apenas o WhatsApp.

## 6. Melhor Envio (opcional)

Preencha `MELHORENVIO_TOKEN` e `MELHORENVIO_CONTATO`, rode `docker compose up -d` e ligue a opção em **Configurações**, junto com o CEP de origem. Se o serviço falhar, valem as regras de frete do painel.

## 7. Backup

O banco e as imagens são copiados todo dia para a pasta `backups/`, e cada cópia fica 14 dias. **Leve essas cópias para fora do servidor**: elas têm dados pessoais dos clientes, então use um destino privado e, de preferência, cifrado.

Fazer uma cópia agora:

```bash
docker compose exec backup sh /backup.sh
```

Restaurar o banco. Isso **substitui os dados atuais**; troque o nome do arquivo:

```bash
docker compose stop app
```

```bash
gunzip -c backups/ARQUIVO.sql.gz | docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -u root "$MYSQL_DATABASE"'
```

Restaurar as imagens e ligar o site de novo:

```bash
docker compose run --rm -T --no-deps --entrypoint tar app -xzf - -C /dados < backups/ARQUIVO.imagens.tar.gz
```

```bash
docker compose start app
```

## 8. Atualizar

```bash
git pull && docker compose up -d --build
```

## 9. Se algo der errado

```bash
docker compose logs --tail 100 app
```

- **O site não abre:** confira se o domínio já aponta para o servidor e veja `docker compose logs caddy`.
- **Pix pago e pedido parado:** confira o endereço do webhook e a assinatura secreta no Mercado Pago.
- **E-mail não chega:** confira os dados de SMTP e configure SPF e DKIM no domínio.

## Outra hospedagem, sem Docker

Serve qualquer lugar com Node.js 22, MySQL 8 e disco permanente. Defina `NODE_ENV=production`, `APP_URL` com `https://`, `STORAGE_DIR` em um disco que não seja apagado, e `TRUST_PROXY=1` se houver um proxy na frente. Se o banco for externo, use `DB_SSL=true`. Rode uma única instância do site: os limites de tentativas ficam na memória do processo.

## Antes de divulgar

- [ ] Tudo o que está em [O que falta configurar](PENDENCIAS.md).
- [ ] A tela inicial do painel não mostra mais itens a preencher.
- [ ] Compra de teste com Pix e cartão, do pagamento ao reembolso.
- [ ] Políticas revisadas por alguém da área jurídica.
- [ ] Uma cópia de segurança restaurada com sucesso em outro lugar.
- [ ] Cada funcionário com o próprio acesso e perfil.

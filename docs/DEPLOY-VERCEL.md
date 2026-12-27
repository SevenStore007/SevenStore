# Publicar com GitHub, Vercel e TiDB

Neste caminho, o **GitHub** guarda o código, a **Vercel** roda o site (loja e painel, front-end e back-end juntos) e o **TiDB Cloud** guarda o banco de dados e as fotos. Os nomes dos botões podem mudar um pouco com o tempo.

Siga na ordem: o banco vem antes da Vercel, porque o site precisa dele para subir.

## Antes de começar

| O que | Custo | Observação |
| --- | --- | --- |
| Conta no GitHub | Grátis | Você já tem |
| Conta no TiDB Cloud | Grátis para começar | Plano Starter: 5 GB e 50 milhões de unidades de uso por mês |
| Conta na Vercel | **Plano Pro, US$ 20 por mês** | O plano grátis (Hobby) não permite uso comercial. Dá para testar nele, mas a loja aberta ao público precisa do Pro |
| Domínio | Anual | Pode ficar para depois: a Vercel dá um endereço `.vercel.app` |
| Loja rodando no seu computador | Grátis | Você vai usar a pasta do projeto no VS Code |

## Etapa 1. Colocar o código na branch principal do GitHub

O código está na branch `claude/amazing-mayer-ntuo5l`. A Vercel publica a branch `main`.

1. Abra `https://github.com/Gabrielrlp/SEVEN7STORE`.
2. Clique em **Compare & pull request**. Se não aparecer, vá em **Pull requests › New pull request** e escolha `base: main` e `compare: claude/amazing-mayer-ntuo5l`.
3. Clique em **Create pull request** e, na tela seguinte, em **Merge pull request** e **Confirm merge**.
4. Volte à página inicial do repositório. Na branch `main`, devem aparecer as pastas `src`, `public`, `api` e o arquivo `vercel.json`.

**Recomendo deixar o repositório privado:** Settings › General › Danger Zone › Change visibility.

## Etapa 2. Criar o banco no TiDB Cloud

1. Entre em `https://tidbcloud.com` e crie a conta. Dá para usar a do GitHub.
2. Crie uma instância **Starter**, compatível com **MySQL**.
3. Em nuvem e região, escolha **AWS** e **N. Virginia (us-east-1)**. É a mesma região do site na Vercel, e isso deixa a loja rápida.
4. Dê o nome `seven-store`, crie e espere ficar pronta.
5. Abra a instância e clique em **Connect**.
6. Clique em **Generate Password**. **Copie a senha na hora:** ela não aparece de novo.
7. Deixe essa tela aberta. Você vai usar **HOST**, **PORT**, **USERNAME** e **PASSWORD**.

O acesso público já vem liberado, e o site só se conecta com criptografia. Não mude essa parte: a Vercel não usa um endereço fixo.

## Etapa 3. Preparar o banco pelo seu computador

Primeiro, coloque a versão nova por cima da sua pasta atual. É nela que estão os seus produtos e fotos.

1. Extraia o zip novo em outro lugar.
2. Copie **o conteúdo** da pasta `seven-store` nova para dentro da antiga, a que tem o arquivo `.env`. Escolha **Substituir os arquivos**.
3. Com o MySQL ligado, abra a pasta antiga no VS Code e rode no terminal (**Command Prompt**):

```bash
npm ci
```

```bash
npm run preparar
```

Agora prepare o banco da loja publicada:

```bash
npm run preparar:producao
```

O comando pergunta, nesta ordem:

1. **HOST, PORT, USERNAME e PASSWORD:** cole os do TiDB com o botão direito do mouse. A senha não aparece na tela, mas foi colada.
2. **Domínio da loja:** aperte Enter se ainda não tiver.
3. **Copiar os produtos deste computador?** Responda `s` para levar produtos, fotos, banners, frete, prêmios e configurações. Clientes, pedidos e senhas não são copiados. Se só há produtos de exemplo, responda `n` e cadastre os reais depois: os de exemplo apareceriam à venda.
4. **Nome, e-mail e senha** do seu acesso ao painel. Use uma senha nova.

No fim, ele cria o arquivo **`.env.vercel`** na pasta do projeto. Esse arquivo tem as senhas do site: não mande para ninguém. O Git já está configurado para não enviar esse arquivo.

Se a internet cair no meio, rode o mesmo comando de novo. Ele continua de onde parou.

## Etapa 4. Publicar na Vercel

1. Entre em `https://vercel.com` com **Continue with GitHub**.
2. Clique em **Add New › Project** e autorize a Vercel a ver o repositório `SEVEN7STORE`.
3. Clique em **Import** ao lado dele.
4. **Não mude** Framework, Build Command nem Output Directory. O projeto já traz essas respostas no `vercel.json`.
5. Abra **Environment Variables**, clique em **Import .env** e escolha o arquivo `.env.vercel`. Se preferir, abra o arquivo no VS Code, copie tudo e cole no primeiro campo. Se aparecer a escolha do ambiente, deixe só **Production**.
6. Clique em **Deploy** e espere terminar.

A cada publicação, o próprio site atualiza a estrutura do banco. Se faltar alguma variável, a publicação para, explica o motivo, e a versão anterior continua no ar.

## Etapa 5. Conferir

1. Abra o endereço que a Vercel mostrou.
2. Coloque `/saude` no fim do endereço. Deve aparecer `{"ok":true}`.
3. Entre em `/admin`, leia o QR Code com o Google Authenticator e guarde os códigos de recuperação.
4. Em **Configurações**, preencha os dados da loja. Comece pelo WhatsApp.
5. Cadastre um produto com foto e confira na loja.
6. Crie uma conta de cliente pelo celular.

Sem o Mercado Pago ligado, o checkout oferece só o WhatsApp. É o esperado nesta etapa.

## Etapa 6. Colocar o domínio

1. No projeto da Vercel, vá em **Settings › Domains** e adicione o domínio. Aceite a sugestão de usar também o endereço com `www`.
2. A Vercel mostra os registros DNS. Copie **os valores que aparecem na sua tela** para o site onde você comprou o domínio, como o Registro.br.
3. Espere a Vercel mostrar o domínio como válido. Pode levar até 24 horas.
4. Abra a loja pelo domínio e veja **qual endereço fica na barra do navegador**, com ou sem `www`.
5. Em **Settings › Environment Variables**, crie ou edite `APP_URL` com esse mesmo endereço, como `https://www.seudominio.com.br`, sem barra no final. O aviso de pagamento do Mercado Pago depende disso.
6. Em **Deployments**, abra o menu da última publicação e clique em **Redeploy**.

Quem entrar pelo endereço `.vercel.app` passa a ser levado para o domínio.

## Etapa 7. Ligar as APIs

Cada API é uma ou mais variáveis em **Settings › Environment Variables**. **Depois de mudar qualquer variável, faça um Redeploy**: sem isso, o site continua com o valor antigo. O passo a passo de cada uma está em [As APIs da loja](APIS.md).

| Ordem | API | Variáveis |
| --- | --- | --- |
| 1 | E-mail | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` |
| 2 | Mercado Pago | `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` |
| 3 | Melhor Envio | `MELHORENVIO_TOKEN`, `MELHORENVIO_CONTATO` |

## Etapa 8. Antes de divulgar

1. Passe a conta da Vercel para o **plano Pro**.
2. Faça uma compra real pequena no Pix e outra no cartão, e devolva as duas.
3. Siga a lista de [O que falta configurar](PENDENCIAS.md).

## Como atualizar o site depois

Toda mudança que entra na branch `main` publica o site sozinha. Se algo der errado, vá em **Deployments**, escolha uma publicação anterior e clique em **Promote** ou **Rollback**.

## O que é diferente na Vercel

O site é o mesmo. Muda só o que acontece por trás:

- **Fotos:** ficam guardadas no banco, porque a Vercel não tem disco permanente. A rede dela guarda uma cópia perto do visitante, então cada foto quase não consulta o banco. O painel reduz fotos grandes antes de enviar.
- **Rotinas** (cancelar pedido vencido, avisar reposição, enviar promoções): rodam junto com as visitas, no máximo uma vez por minuto, e uma vez por dia pelo agendador. Numa hora sem nenhum visitante, elas esperam a próxima visita. No plano Pro, troque `0 9 * * *` por `* * * * *` no `vercel.json` para rodarem a cada minuto. No plano grátis, essa troca faz a publicação falhar.
- **Limite de tentativas:** a contagem do login e dos formulários fica no banco, para valer entre todas as cópias do site.

## Cópia de segurança

- No plano grátis, o TiDB guarda cópias automáticas por **1 dia**. Com um limite de gasto acima de zero, o padrão passa a 14 dias. Recomendo isso antes de abrir a loja.
- Guarde o `.env.vercel` em um gerenciador de senhas. Sem a `APP_KEY`, a verificação em duas etapas da equipe precisa ser refeita.

## Se der erro

| O que aparece | O que fazer |
| --- | --- |
| A publicação falha com “Faltam variáveis na Vercel” | Importe o `.env.vercel` em Settings › Environment Variables, marcado para Production, e faça Redeploy |
| A publicação falha em “Access denied” | A senha do TiDB está errada. Gere outra em Connect, troque `DB_PASSWORD` e faça Redeploy |
| Página de erro 500 da Vercel, sem o visual da loja | Abra **Logs** no projeto. A mensagem diz qual variável falta ou está errada |
| “Algo deu errado do nosso lado” em todas as páginas | Abra **Logs** no projeto da Vercel. Quase sempre é o banco: confira `DB_HOST`, `DB_USER` e `DB_PASSWORD` |
| “Sua sessão foi atualizada…” ao entrar | O `APP_URL` está diferente do endereço que você abriu. Corrija e faça Redeploy |
| Mudei uma variável e nada aconteceu | Faltou o Redeploy |
| O `preparar:producao` não conecta | Confira o HOST e a sua internet. Para começar de novo, apague o `.env.vercel` |
| O site para no fim do mês | O uso grátis do TiDB acabou. Defina um limite de gasto no painel deles |

## Onde conferir preços e limites

Os valores deste guia foram consultados em 27/12/2026 e podem mudar.

- Vercel: [planos e preços](https://vercel.com/pricing), [uso comercial no plano grátis](https://vercel.com/docs/plans/hobby), [limites](https://vercel.com/docs/limits), [agendador](https://vercel.com/docs/cron-jobs/usage-and-pricing), [variáveis](https://vercel.com/docs/environment-variables) e [domínio](https://vercel.com/docs/domains/set-up-custom-domain).
- TiDB Cloud: [limites do plano grátis](https://docs.pingcap.com/tidbcloud/serverless-limitations/), [cópias de segurança](https://docs.pingcap.com/tidbcloud/backup-and-restore-serverless/) e [conexão](https://docs.pingcap.com/tidbcloud/connect-via-standard-connection-serverless/).

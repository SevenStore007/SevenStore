# Configurar e-mail, pagamento e entrega

Siga na ordem. Você vai usar três lugares: o site do serviço, a **Vercel** (onde ficam as chaves) e o **painel** da loja.

**Como criar uma chave na Vercel:** no projeto, abra **Settings › Environment Variables**, crie a variável para **Production** e salve. Depois vá em **Deployments**, abra o menu da última publicação e clique em **Redeploy**. Sem o Redeploy, o site continua com o valor antigo.

**Como testar:** no painel, abra **Configurações › Integrações**. Cada serviço tem um botão de teste, que explica o que está errado.

Nunca mande uma chave por mensagem nem coloque no GitHub. Os nomes dos botões dos serviços podem mudar com o tempo.

## 1. E-mail (SMTP)

Você precisa de duas coisas diferentes:

- **Um serviço que envia** os avisos do site. Recomendo o **Resend**: o plano grátis envia 100 e-mails por dia. O **Brevo** envia 300 por dia no grátis, mas coloca a marca dele no e-mail.
- **Uma caixa de entrada** para ler as respostas, como `contato@seudominio.com.br`. Você contrata à parte, por exemplo no Google Workspace. O site não recebe e-mails.

Passo a passo com o Resend:

1. Crie a conta em `https://resend.com`.
2. Abra **Domains › Add Domain** e digite o domínio da loja.
3. Ele mostra alguns registros DNS. Cadastre todos, como explica a parte 2 deste guia, e espere o domínio aparecer como **Verified**.
4. Abra **API Keys › Create API Key**, com permissão só de envio, e copie a chave. Ela aparece uma vez.
5. Crie na Vercel:

| Variável | Valor no Resend | Valor no Brevo |
| --- | --- | --- |
| `SMTP_HOST` | `smtp.resend.com` | `smtp-relay.brevo.com` |
| `SMTP_PORT` | `587` | `587` |
| `SMTP_USER` | `resend` | O login que aparece na página de SMTP |
| `SMTP_PASSWORD` | A chave do passo 4 | A chave de SMTP |
| `MAIL_FROM` | `Seven Store <contato@seudominio.com.br>` | Igual |

6. Faça o Redeploy.
7. No painel, preencha o **E-mail** em **Configurações › Dados da loja**. Quando o cliente responder a um aviso, a resposta vai para esse endereço.
8. Em **Integrações › E-mail**, clique em **Enviar teste**.

## 2. SPF, DKIM e DMARC

São três registros públicos do domínio que provam que o e-mail é mesmo da loja. Sem eles, os avisos caem no spam. Quem cadastra é quem tem acesso ao lugar onde o domínio foi comprado.

1. Entre no site do domínio (por exemplo, Registro.br) e abra a **zona DNS**. Se o domínio usa os servidores da Vercel, a zona fica em **Domains**, na Vercel.
2. Cadastre os registros **que aparecem na sua tela** do serviço de e-mail. Os valores mudam de conta para conta. No Resend, eles são deste tipo:

| Para que serve | Tipo | Nome | Valor |
| --- | --- | --- | --- |
| SPF | TXT | `send` | Copie do Resend |
| Retorno de erros | MX | `send` | Copie do Resend |
| DKIM | TXT | `resend._domainkey` | Copie do Resend |
| DMARC | TXT | `_dmarc` | `v=DMARC1; p=none;` |

3. Espere. Pode levar até 48 horas.
4. No painel, clique em **Integrações › Conferir domínio**.
5. Depois de umas duas semanas sem problema, troque o DMARC para `v=DMARC1; p=quarantine;`. Aí quem tentar enviar e-mail fingindo ser a loja vai para o spam.

Cuidados:

- Só pode existir **um** SPF em cada nome e **um** DMARC. Se já houver outro, junte em vez de criar.
- Não apague os registros MX da caixa de entrada da loja, nem os que apontam para a Vercel.

## 3. Conta da loja no Mercado Pago

1. Abra `https://www.mercadopago.com.br` e clique em criar conta. Use um e-mail da loja, e não o de um funcionário.
2. Escolha a conta **para o negócio** e informe o CNPJ. Dá para abrir com CPF. A resposta completa está nas [dúvidas](ENTREGA-4.md).
3. Envie o documento e a selfie do responsável e espere a aprovação.
4. Ative a verificação em duas etapas da conta.
5. Cadastre uma **chave Pix**. Sem ela, o Pix do site é recusado.
6. Em custos, veja as taxas e escolha em quantos dias o dinheiro do cartão cai. Quanto mais rápido, maior a taxa.
7. Se a loja oferece parcelas sem juros, ative o parcelamento sem acréscimo com o mesmo número de parcelas do painel. Essa taxa é paga pela loja.

## 4. Ligar Pix, cartão e boleto

1. Em [Suas integrações](https://www.mercadopago.com.br/developers/panel/app), crie uma aplicação do tipo **Checkout Pro**.
2. Copie o **Access Token** e crie `MERCADOPAGO_ACCESS_TOKEN`.
3. Em **Webhooks**, cadastre `https://www.seudominio.com.br/webhooks/mercadopago`, com o mesmo endereço do `APP_URL`. Marque **Pagamentos**, salve e copie a **assinatura secreta** para `MERCADOPAGO_WEBHOOK_SECRET`.
4. Faça o Redeploy, com as duas variáveis criadas. Com uma só, a publicação para.
5. Em **Integrações › Mercado Pago**, clique em **Testar chave**. A tela mostra se Pix, cartão e boleto estão disponíveis na sua conta.
6. Faça uma compra pequena de verdade no Pix e outra no cartão, e devolva as duas pelo painel.

**Boleto:** já está pronto, mas vem **desligado**. Para ligar, marque **Aceitar boleto** em **Configurações › Pagamento** e escolha o vencimento.

Pense antes de ligar: o boleto leva até 3 dias úteis para confirmar, e as peças ficam reservadas até 5 dias depois do vencimento. Quem gera o boleto e não paga segura o estoque nesse tempo.

Os testes com cartão e os erros comuns estão em [Ligar o Pix e o cartão](PAGAMENTOS.md).

## 5. Entrega em Uberlândia por R$ 15

**A regra já vem criada.** Ela aparece para os CEPs de 38400-000 a 38439-999 e cobra R$ 15 fixos, com qualquer peso. Essa faixa é a cidade toda, com a área rural. Se não quiser atender a zona rural, termine em 38415-999. Se a loja já tinha uma entrega própria cadastrada, nada muda.

O prazo que aparece para o cliente, **1 a 3 dias úteis, é uma sugestão minha**. Confira e mude se precisar.

Para mudar ou criar outra:

1. No painel, abra **Frete** e clique em **Entrega em Uberlândia**. Para outra região, clique em **Nova regra de frete**.
2. Preencha o **CEP inicial** e o **CEP final**.
3. Marque **Entrega feita pela loja**. Assim ela continua aparecendo ao lado dos Correios.
4. Em **Valor**, coloque `15,00`. Deixe **Por kg extra** vazio, para a taxa ser fixa.
5. Informe o prazo e salve.

Para dar entrega grátis acima de um valor, preencha **Grátis acima de** na mesma regra.

## 6. Melhor Envio

Ele calcula os Correios e as transportadoras e vende a etiqueta, sem contrato com os Correios.

**Ligar a cotação**

1. Crie a conta grátis em `https://melhorenvio.com.br`, com o CNPJ da loja.
2. Em **Integrações › Permissões de acesso**, gere um token. Marque as permissões de **calcular fretes**, **adicionar ao carrinho** e **rastrear envios**.
3. Crie na Vercel `MELHORENVIO_TOKEN`, com o token, e `MELHORENVIO_CONTATO`, com um e-mail da loja. Faça o Redeploy.
4. No painel, em **Configurações › Frete**, preencha o CEP e o endereço de onde os pedidos saem e marque **Calcular também pelo Melhor Envio**.
5. Em **Configurações › Dados da loja**, preencha razão social, CNPJ, WhatsApp e e-mail. Eles vão na etiqueta.
6. Em **Integrações › Melhor Envio**, clique em **Testar cotação**.
7. Confira o peso e as medidas dos produtos. É com eles que o frete é calculado.

O token tem validade. Anote a data. Se ele vencer, a loja volta a usar as suas regras de frete, sem parar de vender.

**Despachar um pedido**

1. Abra o pedido pago. Se o cliente escolheu um serviço do Melhor Envio, aparece o quadro **Etiqueta de envio**.
2. Digite o CPF de quem vai receber e, se houver, a chave da nota fiscal. O CPF não fica gravado na loja.
3. Clique em **Levar ao carrinho do Melhor Envio**. Nada é cobrado.
4. No site do Melhor Envio, confira, pague e imprima a etiqueta.
5. Cole na embalagem e leve ao ponto de postagem.
6. De volta ao pedido, clique em **Atualizar situação e rastreio**. Depois mude o status para **Enviado**: o cliente recebe o rastreio por e-mail.

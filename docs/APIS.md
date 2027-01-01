# As APIs da loja

API é a forma de o site conversar com outro serviço. O código das APIs abaixo **já está pronto**. O que falta é criar a conta em cada serviço, copiar as chaves e testar.

O passo a passo mais completo está em [Configurar e-mail, pagamento e entrega](CONFIGURAR-SERVICOS.md). Depois de ligar cada API, teste no painel, em **Configurações › Integrações**.

**Regra de ouro:** chave de API é senha. Coloque só nas variáveis da hospedagem. Nunca mande por mensagem nem coloque no GitHub.

| API | Para que serve | Sem ela | Custo | Situação |
| --- | --- | --- | --- | --- |
| Mercado Pago | Pix, cartão e boleto, confirmação automática e reembolso | O checkout oferece só o WhatsApp | Taxa por venda, conforme o seu contrato | Falta a chave |
| E-mail (SMTP) | Confirmar pedido, recuperar senha, avisos e promoções | Nenhum e-mail sai | Há planos grátis | Falta a chave |
| Melhor Envio | Calcular Correios e transportadoras, e criar etiquetas | Valem as regras de frete do painel | Conta grátis. Você paga a etiqueta | Falta a chave. É opcional |
| ViaCEP | Preencher o endereço pelo CEP | O cliente digita o endereço | Grátis | **Funcionando.** Não precisa de chave |
| WhatsApp (link) | Abrir a conversa com a mensagem pronta | O botão leva à página de contato | Grátis | **Funcionando** depois de cadastrar o número no painel |
| WhatsApp (API oficial) | Mandar mensagens sozinho | A equipe aperta enviar | Por mensagem | Futuro. Não foi programado |

## 1. E-mail

**Como funciona:** o site entrega cada mensagem a um serviço de envio, e ele leva até a caixa do cliente.

Comece por ela: a recuperação de senha e a confirmação do pedido dependem do e-mail.

1. Crie a conta em um serviço de envio. O **Brevo** e o **Resend** têm plano grátis: cerca de 300 e 100 e-mails por dia. Confira os limites atuais no site deles.
2. Cadastre o seu domínio lá e copie os registros DNS que ele pedir (SPF, DKIM e DMARC). Eles evitam que os e-mails caiam no spam.
3. Gere a senha de SMTP e crie as variáveis:

| Variável | O que colocar |
| --- | --- |
| `SMTP_HOST` | O servidor que o serviço informar |
| `SMTP_PORT` | `587` |
| `SMTP_USER` | O usuário de SMTP |
| `SMTP_PASSWORD` | A senha de SMTP |
| `MAIL_FROM` | `Seven Store <contato@seudominio.com.br>` |

4. Faça Redeploy e teste em **Esqueci a senha**.

## 2. Mercado Pago

**Como funciona:** no Pix, o site pede ao Mercado Pago um QR Code e mostra na página do pedido. No cartão, o cliente é levado à página segura do Mercado Pago, e a loja nunca vê o número. Quando o dinheiro cai, o Mercado Pago avisa o site, e o pedido vira “Pago”. Esse aviso se chama **webhook**.

1. Use uma conta **da empresa**, verificada e com **chave Pix** cadastrada.
2. Em [Suas integrações](https://www.mercadopago.com.br/developers/panel/app), crie uma aplicação do tipo **Checkout Pro**.
3. Copie o **Access Token** de teste para `MERCADOPAGO_ACCESS_TOKEN`.
4. Em **Webhooks**, coloque `https://www.seudominio.com.br/webhooks/mercadopago`, com o mesmo endereço do `APP_URL`, marque **Pagamentos** e salve. Copie a **assinatura secreta** para `MERCADOPAGO_WEBHOOK_SECRET`.
5. Crie as **duas** variáveis e só então faça Redeploy. Teste com um cartão de teste.
6. Troque pelo Access Token de **produção**, faça Redeploy e faça uma compra real pequena.

O site recusa avisos sem a assinatura correta e ainda confere o valor no Mercado Pago. O guia completo, com os erros comuns, está em [Ligar o Pix e o cartão](PAGAMENTOS.md).

## 3. Melhor Envio

**Como funciona:** o cliente digita o CEP, o site manda peso e medidas ao Melhor Envio e mostra o preço e o prazo de cada transportadora.

Vale a pena se você vende para outros estados. A API dos próprios Correios exige contrato, e o Melhor Envio não.

1. Crie a conta grátis em `https://melhorenvio.com.br`.
2. Em **Integrações › Permissões de acesso**, gere um token com permissão para **calcular fretes**, **adicionar ao carrinho** e **rastrear envios**.
3. Crie `MELHORENVIO_TOKEN` com o token e `MELHORENVIO_CONTATO` com um e-mail da loja.
4. Faça Redeploy.
5. No painel, em **Configurações › Frete**, preencha o **CEP de onde os pedidos saem** e marque a opção do Melhor Envio.

Veja se o token tem data de validade e anote. Se ele vencer, a loja continua funcionando com as regras de frete do painel.

No pedido pago, a equipe leva a etiqueta ao carrinho do Melhor Envio com um botão. O pagamento e a impressão são feitos no site deles.

## 4. WhatsApp automático (futuro)

Para o site mandar mensagens sozinho, é preciso a **WhatsApp Business Platform**, da Meta: empresa verificada, um número só para isso, modelos de mensagem aprovados e custo por mensagem. Ainda não foi programado. Vale fazer depois que a loja estiver vendendo.

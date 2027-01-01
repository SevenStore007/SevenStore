# Ligar o Pix, o cartão e o boleto

O código do pagamento já está pronto e usa o **Mercado Pago**. Falta criar a conta, copiar duas chaves para a Vercel e testar. Os nomes dos botões do Mercado Pago podem mudar com o tempo.

## Como funciona

| | Pix | Cartão |
| --- | --- | --- |
| O que o cliente vê | QR Code e “copia e cola” na página do pedido | Botão que leva à página segura do Mercado Pago |
| Quem recebe os dados | Ninguém digita dados | Só o Mercado Pago. O site nunca vê o cartão |
| Confirmação | O Mercado Pago avisa o site, que consulta o pagamento e confere o valor | Igual |

O **boleto** usa a mesma página segura do cartão. Ele vem desligado: ligue em **Configurações › Pagamento**. A confirmação leva até 3 dias úteis.

No seu computador, sem as chaves, o pagamento é simulado. É assim mesmo: o aviso do Mercado Pago só chega a um site publicado com `https://`. Faça os testes reais **depois do deploy**.

## 1. Preparar a conta

1. Crie ou use uma conta do Mercado Pago **da loja**, de preferência com o CNPJ. O dinheiro das vendas cai nela.
2. Complete a verificação de identidade.
3. Cadastre uma **chave Pix** na conta. Sem ela, o Pix é recusado.
4. Veja nas opções de custo as **taxas** e em quantos dias o dinheiro é liberado.
5. Se a loja oferece parcelas sem juros, ative o parcelamento sem acréscimo na conta, com o mesmo número de parcelas de **Configurações › Pagamento** do painel. Se não ativar, o Mercado Pago pode cobrar juros do cliente.

## 2. Criar a aplicação

1. Abra [Suas integrações](https://www.mercadopago.com.br/developers/panel/app) e entre com a conta da empresa.
2. Clique em **Criar aplicação** e dê o nome “Seven Store”.
3. Escolha pagamentos on-line, em um site próprio. Se ele pedir o produto, marque **Checkout Pro**.

## 3. Copiar as chaves

As chaves são como a senha do caixa: **nunca mande por mensagem, e-mail ou chat, nem coloque no GitHub**.

| Onde está no Mercado Pago | Variável na Vercel |
| --- | --- |
| Credenciais › **Access Token** | `MERCADOPAGO_ACCESS_TOKEN` |
| Webhooks › **Assinatura secreta** (passo 4) | `MERCADOPAGO_WEBHOOK_SECRET` |

As variáveis ficam em **Settings › Environment Variables**. Crie as duas antes do Redeploy: com o Access Token e sem a assinatura, a publicação para.

Comece com as **credenciais de teste**. A “Public Key” não é usada.

## 4. Ligar o aviso de pagamento (webhook)

É por ele que o pedido vira “Pago” sozinho.

1. Na aplicação, abra **Webhooks › Configurar notificações**.
2. Coloque `https://www.seudominio.com.br/webhooks/mercadopago`, com o mesmo endereço do `APP_URL`. Se um tiver `www` e o outro não, o aviso não chega. Preencha no modo de teste e no de produção.
3. Marque o evento **Pagamentos** e salve.
4. Copie a **assinatura secreta** que aparece para `MERCADOPAGO_WEBHOOK_SECRET`.
5. Na Vercel, faça um **Redeploy**, para o site ler as chaves novas. Em servidor próprio, as chaves ficam no `.env` e o comando é `docker compose up -d`.

O site recusa avisos sem essa assinatura. Assim, ninguém consegue fingir que pagou.

## 5. Testar

1. **Aviso:** em Webhooks, use **Simular notificação**. A resposta não pode ser 401. Se for, a assinatura secreta está errada. Uma simulação com um pagamento inventado pode responder 500, porque esse pagamento não existe.
2. **Cartão:** faça um pedido no site e pague com um [cartão de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/integration-test/test-purchases). O nome do titular define o resultado: `APRO` aprova e `FUND` recusa por falta de saldo.
3. Confira se o pedido virou “Pago” no painel e se o e-mail chegou.

## 6. Passar para valer

1. Troque o `MERCADOPAGO_ACCESS_TOKEN` pelo de **produção** e reinicie o site.
2. Faça uma compra de verdade de um produto barato com **Pix** e outra com **cartão**.
3. Confira o valor no Mercado Pago, o status no painel e a baixa no estoque.
4. Devolva os dois valores pelo botão **Reembolsar** do pedido.

Só divulgue a loja depois disso.

## Se algo der errado

| Problema | O que conferir |
| --- | --- |
| O checkout só oferece o WhatsApp | O `MERCADOPAGO_ACCESS_TOKEN` está vazio ou o site não foi reiniciado |
| “Não conseguimos gerar o pagamento” | Chave Pix cadastrada e token do ambiente certo. Veja **Logs** no projeto da Vercel |
| Pagou e o pedido não mudou | Endereço do webhook e assinatura secreta |
| Aparecem juros no cartão | Parcelamento sem acréscimo ativado na conta do Mercado Pago |

Documentação oficial: [webhooks](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks), [contas de teste](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/test/accounts) e [compras de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/integration-test/test-purchases).

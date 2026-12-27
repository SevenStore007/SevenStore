# Regras de negócio e processos

O que o sistema decide sozinho, em que ordem, e onde isso está no código. Para o uso diário, veja o [guia do painel](PAINEL.md).

## Preço

`src/services/precos.js` e a visão `vw_precos` no banco. Tudo em centavos, calculado no servidor.

1. **Preço do produto:** o menor entre o preço cheio, o preço promocional e o preço com a maior promoção ativa. Promoções não se somam.
2. **Cupom:** incide sobre a soma dos produtos e nunca passa dela.
3. **Pix:** a porcentagem incide sobre os produtos já com cupom.
4. **Frete:** entra por último, sem desconto de cupom ou de Pix.

Exemplo: produto de R$ 399,90 com cupom de 10% (R$ 39,99), Pix de 3% (R$ 10,80) e frete de R$ 19,90 dá **R$ 369,01**.

As parcelas são o preço dividido, arredondado para cima no centavo, sem juros. A condição real depende da conta no Mercado Pago.

Se o preço, o cupom ou o frete mudar enquanto o cliente está no checkout, o pedido não é criado: ele vê o novo total e confirma de novo.

## Frete

`src/services/frete.js`

1. Com o Melhor Envio ligado e o CEP de origem preenchido, a cotação vem dele.
2. Com ele respondendo, das regras do painel só entram as marcadas como **entrega feita pela loja**. Se ele falhar ou estiver desligado, valem todas.
3. O pacote soma os pesos, empilha as alturas e usa a maior largura e o maior comprimento.
4. O frete grátis considera os produtos já com cupom e zera a opção mais barata.

## Do carrinho ao pedido

1. O carrinho fica na sessão, com até 20 unidades por item. Não reserva estoque.
2. No checkout, o cliente entra na conta ou compra sem cadastro. Sem conta, um aviso explica que não será possível acompanhar a entrega. Depois da compra, ele pode criar uma conta e guardar o pedido nela.
3. O CEP preenche e trava rua, bairro, cidade e UF. O servidor consulta de novo e o resultado do CEP vale mais do que o que veio do navegador. O que o CEP não informa fica aberto.
4. Ao confirmar, uma única transação trava o estoque, confere preço e cupom, cria o pedido e baixa as peças. Dois clientes não compram a mesma última unidade.
5. Clicar duas vezes não cria dois pedidos.
6. A reserva dura o tempo definido em **Configurações › Pagamento** (30 minutos, no valor inicial).

## Status do pedido

```
aguardando_pagamento ─> pago ─> em_separacao ─> enviado ─> entregue ─> devolvido
        │                │           │             └──────────────────────> ↑
        └────────────────┴───────────┴──> cancelado
```

Um pedido pago também pode ir direto para enviado ou entregue. `cancelado` e `devolvido` são finais. A lista oficial é `TRANSICOES`, em `src/models/Pedido.js`.

| Situação | O que acontece |
| --- | --- |
| Pagamento confirmado | Vira pago, conta nos mais vendidos e o cliente recebe e-mail |
| Prazo vencido sem pagamento | Uma rotina, a cada minuto, cancela, devolve as peças e libera o uso do cupom |
| Pagamento chega junto com o vencimento | O pagamento vale: a rotina só cancela quem ainda está aguardando |
| Pagamento chega depois do cancelamento | O pedido volta a ser pago e baixa o estoque de novo. Sem saldo, fica um alerta no painel e o cliente é avisado |
| Cliente desiste antes de pagar | Ele mesmo cancela na página do pedido, menos com pagamento em análise |
| Loja cancela um pedido pago | As peças voltam, e o alerta de reembolso fica até o dinheiro ser devolvido |
| Venda manual aguardando pagamento | Não vence sozinha |

## Pagamento

`src/services/pagamentos.js` e `src/services/mercadoPago.js`

- O cartão é digitado no Mercado Pago. O site nunca recebe esses dados.
- O aviso do Mercado Pago só vale com assinatura correta. Ainda assim, o sistema consulta o pagamento e confere valor, moeda e pedido.
- Avisos repetidos não têm efeito.
- A soma dos reembolsos nunca passa do total do pedido.
- Sem as chaves, em produção, o checkout oferece só o WhatsApp. Em desenvolvimento, há um pagamento simulado.

## Trocas e devoluções

- Podem ser pedidas depois do envio, por item e quantidade. A mesma unidade não entra em duas solicitações.
- Caminho: solicitada, aprovada e concluída. Pode ser recusada antes de concluir. A que a equipe abre já nasce aprovada.
- A troca é pela mesma peça em outro tamanho ou cor.
- **Troca** não tira a peça dos mais vendidos. **Devolução** concluída tira.
- O pedido só passa a “devolvido” quando **todas** as peças voltaram em devoluções concluídas.
- Uma peça não volta duas vezes para o estoque.
- Não há bloqueio automático por prazo. A página do cliente informa os 7 dias do art. 49 do Código de Defesa do Consumidor, e a loja avalia cada caso.

## Catálogo

- **Mais vendidos:** soma das peças de pedidos pagos, em separação, enviados e entregues, menos as devolvidas. Ninguém digita esse número.
- Produto sem estoque continua visível, como “Fora de estoque”, no fim das listas.
- Categoria oculta esconde os produtos dela. Subcategoria oculta não esconde o produto, só o atalho.
- Fotos com cor marcada aparecem quando o cliente escolhe a cor, no carrinho e no pedido.
- Excluir um produto o tira da loja e mantém os pedidos antigos.
- Não há contagem regressiva, “pessoas vendo agora” nem avaliação inventada.

## Avaliações

Só avalia quem tem o pedido **entregue**, uma vez por produto em cada pedido. A avaliação aparece depois de aprovada no painel.

## Relatórios

- **Faturamento** é o total dos pedidos pagos do período. Reembolsos aparecem separados, sem descontar.
- **Margem** usa o custo guardado no momento da venda e não considera descontos, frete e taxas.

## Endereços do site

| Endereço | Página |
| --- | --- |
| `/` | Início |
| `/produtos`, `/lancamentos`, `/mais-vendidos`, `/promocoes` | Listas |
| `/categoria/:categoria`, `/categoria/:categoria/:sub` | Categoria e subcategoria |
| `/busca?q=` | Busca |
| `/produto/:slug` | Produto |
| `/carrinho`, `/checkout`, `/pedido/:codigo` | Compra e acompanhamento |
| `/conta` | Pedidos, avisos, dados, endereços e avaliações do cliente |
| `/pontos` | Saldo, prêmios e trocas, com o programa ligado |
| `/contato`, `/avaliacoes`, `/politicas/:nome` | Institucional |
| `/admin` | Painel. A permissão de cada tela está em `src/routes/admin.js` |
| `/webhooks/mercadopago` | Aviso de pagamento |
| `/saude` | Verificação do servidor |

## Avisos ao cliente

- As etapas da entrega (separação, envio, entrega) vão por e-mail e para a aba Avisos de quem comprou com conta. Nas vendas registradas pela equipe, vão por e-mail a quem informou o endereço.
- Pedido feito, pagamento, cancelamento e trocas são avisados por e-mail a todos.

## Programa de pontos

`src/services/pontos.js`

- Só ganha pontos quem está com a conta aberta na hora da compra. Guardar depois um pedido feito sem conta não gera pontos. Vendas registradas pela equipe também não.
- A conta é `faixas completas x pontos`, sobre os produtos já com cupom e desconto do Pix, sem o frete. Com 1 ponto a cada R$ 10, uma compra de R$ 199,90 dá 19 pontos.
- A regra em vigor é copiada para o pedido. Mudar ou desligar o programa não altera o que já foi prometido.
- Os pontos entram quando o pagamento é confirmado. Cancelamento, devolução e reembolso tiram os pontos na mesma proporção. Se o cliente já gastou, o saldo fica negativo até ele comprar de novo.
- A troca trava a conta do cliente e o prêmio: duas trocas ao mesmo tempo não gastam os mesmos pontos nem levam o último brinde. Clicar duas vezes troca uma vez.
- Os pontos não vencem.

## Fora de estoque e reposição

- Um produto fica fora de estoque quando as peças acabam ou quando a equipe marca. Marcado, não pode ser comprado nem se já estiver no carrinho.
- Ele vai para o fim de todas as listas, em qualquer ordenação.
- O aviso de reposição pode ser para o produto ou para um tamanho e cor. Uma rotina, a cada minuto, avisa quem esperava. Cada pedido gera um aviso, e o aviso não reserva a peça.
- O contato é apagado 90 dias depois do aviso.

## Termos e novidades

- O aceite guarda a data e uma versão, calculada a partir do texto. Se os termos ou a privacidade mudam, a versão muda e o cliente aceita de novo ao entrar.
- A mensagem de novidades vai só para quem tem autorização valendo na hora do envio. Cada pessoa recebe no máximo uma vez por canal, mesmo que o servidor reinicie no meio.

## Limites de tentativas

`src/middlewares/limites.js`. Ao passar do limite, a pessoa vê uma mensagem e tenta depois.

| Ação | Limite por IP |
| --- | --- |
| Qualquer página | 300 por minuto |
| Entrar | 20 erros em 15 minutos, e 8 por e-mail |
| Criar conta | 10 por hora |
| Recuperar senha | 10 por hora, e 3 por e-mail |
| Contato, novidades, avaliação, devolução, envio de promoções | 8 em 10 minutos |
| Frete, CEP, checkout | 30 por minuto |
| Pagar de novo ou cancelar | 15 em 10 minutos |
| Cupom | 20 em 10 minutos |

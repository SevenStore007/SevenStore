# Como testar

Roteiro para conferir a loja com os produtos de exemplo, na ordem das etapas do projeto. Prepare o ambiente pelo [README](../README.md).

## 1. Banco e estrutura

1. Rode `npm run db:migrar` duas vezes. Na segunda, nenhuma linha “Aplicada” deve aparecer.
2. Abra <http://localhost:3000/saude>. A resposta deve ser `{"ok":true}`.

## 2. Loja

1. Na página inicial, use as setas do banner e clique em um deles.
2. Abra **Produtos** e entre em uma subcategoria.
3. Em **Todos os produtos**, marque uma cor e um tamanho e aplique uma faixa de preço.
4. Na camiseta de exemplo, troque a cor. A foto deve mudar junto.
5. Coloque um CEP e calcule o frete.
6. Repita no celular. O filtro começa fechado, e o botão Comprar fica embaixo ao rolar a página.

## 3. Conta e painel

1. Crie uma conta de cliente, saia e entre de novo.
2. Rode `npm run admin:criar` e entre em `/admin`. O painel deve exigir a verificação em duas etapas.
3. Mude o preço de um produto e veja a mudança no site.
4. Crie um funcionário com o perfil Estoquista e entre com ele. Pedidos e configurações não devem aparecer.

## 4. Pagamento, frete e pedidos

Sem as chaves do Mercado Pago, o pagamento é simulado e nada é cobrado.

1. Compre um produto com o cupom de exemplo e Pix. Confira o desconto e o total.
2. Digite outro CEP e veja o endereço mudar sozinho. Clique em **Simular aprovação**. O pedido vira “Pago” e o estoque diminui.
3. No painel, marque como enviado, com um rastreio, e depois como entregue.
4. Na página do pedido, peça uma troca. Aprove e conclua no painel.
5. Registre uma venda de WhatsApp com endereço de entrega.
6. Faça outra compra e use **Desistir da compra**. As peças voltam ao estoque.

Os e-mails ficam em `storage/emails`, para você abrir no navegador.

7. Compre sem entrar na conta e veja o aviso. Depois, crie a conta e guarde o pedido nela.
8. Em **Novidades › Nova mensagem**, mande um teste para o seu e-mail.

9. Entre em uma conta, compre e simule a aprovação. Veja os pontos em **Pontos** e troque por um prêmio.
10. No painel, marque um produto como fora de estoque. No site, peça o aviso. Volte a vender e veja o e-mail em `storage/emails` depois de um minuto.
11. Em **Pontos**, pause as trocas e desligue o programa. Confira o site depois de cada botão.

## 5. Testes automáticos

```bash
npm test
```

## 6. Antes de abrir

Com as chaves reais, faça uma compra pequena com Pix e outra com cartão, do pagamento ao reembolso. Siga o [guia de pagamento](PAGAMENTOS.md).

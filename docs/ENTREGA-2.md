# Entrega de 27/12/2026: resultado de cada pedido

| Nº | Pedido | Como foi testado | Resultado |
| --- | --- | --- | --- |
| 1 | Pontos automáticos por valor de compra | Compra de R$ 349,90 com a conta aberta, no computador e no celular: 34 pontos. Também: compra sem conta, frete, cancelamento, reembolso parcial e aviso de pagamento repetido | Aprovado |
| 1.1 | Página de prêmios no painel | Cadastro de cupom e de brinde, com dados certos e com dados faltando. Conferido que só quem tem permissão acessa | Aprovado |
| 1.2 | Página de troca para o cliente | Troca de 20 pontos por cupom nas duas telas: o saldo caiu de 34 para 14. Cupom usado pelo dono, recusado em outra conta e na segunda vez. Duas pessoas disputando o último brinde | Aprovado |
| 1.3 | Botão que desliga pontos e trocas | Trocas pausadas: a página avisa e recusa. Programa desligado: nada sobre pontos aparece no site, e o saldo fica guardado | Aprovado |
| 2 | Produto fora de estoque com aviso | Marcado no painel: foi para o fim da lista, perdeu o botão de comprar e abriu o pedido de aviso. De volta ao estoque, o e-mail saiu uma vez e a conversa do WhatsApp ficou pronta para a equipe | Aprovado |
| 3 | Brincos para Brincos/Piercings | Menu aberto no computador e no celular. O item fica em Acessórios, não em Outros | Aprovado |
| 4 | Perfume para Perfumaria | Menu aberto nas duas telas, em Outros | Aprovado |
| 5 | Categoria Skate Shop depois de Outros | Ordem conferida no menu e página aberta | Aprovado |
| 6 | Chaveiros em Acessórios | Menu e página abertos | Aprovado |
| 7 | Cadarços/Laces em Outros | Menu e página abertos. Escrito “Cadarços”, a grafia correta | Aprovado |
| 8 | Gorro para Gorro/Bandana | Menu aberto nas duas telas | Aprovado |
| 9 | Moletons para Moletons/Inverno | Menu, página inicial e filtros | Aprovado |
| 10 | Categoria Sport | Menu e página abertos, depois de Skate Shop | Aprovado |
| 11 | Um produto em cada área nova | Skate, camisa esportiva, chaveiro e cadarço, com fotos de exemplo. Compra feita com o skate | Aprovado |

## Falhas encontradas e corrigidas nos testes

- **Dois clientes pagando a mesma peça no mesmo instante:** um dos pagamentos dava erro. Agora os dois são confirmados. Um teste com seis pagamentos simultâneos cobre isso.
- **Foto de produto esgotado:** as duas fotos apareciam uma por cima da outra. Corrigido.

## Números

- 98 testes automáticos aprovados.
- 59 telas em 5 larguras, sem conteúdo cortado.
- 500 links, nenhum quebrado.

O envio real de e-mail não foi testado, porque depende da conta da loja. No teste, o e-mail é gravado em arquivo.

# O site está pronto para a Vercel?

**O zip anterior não estava. Este está.** O anterior funcionava no seu computador ou em um servidor próprio, mas falharia na Vercel com o TiDB. O visual, as páginas e as regras da loja continuam iguais.

## O que impedia e o que foi feito

| O que falharia | O que foi feito |
| --- | --- |
| Faltava a entrada do site e a configuração da Vercel | Criados `api/index.js` e `vercel.json` |
| O TiDB recusava partes da criação do banco e várias consultas, como a da página inicial e a do filtro de cor | Comandos ajustados para funcionar no MySQL e no TiDB |
| As fotos eram gravadas em disco, e a Vercel não tem disco permanente | Na Vercel, as fotos ficam no banco |
| Fotos somando mais de 4,5 MB seriam recusadas | O painel reduz as fotos antes de enviar, também no iPhone |
| A Vercel nem sempre avisa que o site está publicado. Sem esse aviso, a loja aceitaria o pagamento simulado dos testes | Na Vercel, o site é sempre tratado como loja de verdade |
| As rotinas (cancelar pedido vencido, avisar reposição, enviar promoções) precisam de um processo sempre ligado | Rodam junto com as visitas e uma vez por dia pelo agendador |
| O limite de tentativas de senha valeria só para uma cópia do site | A contagem fica no banco |
| E-mails poderiam se perder depois da resposta ao cliente | O site espera o envio terminar em segundo plano |
| Não havia um jeito simples de criar o banco e as chaves | Novo comando `npm run preparar:producao` |

## Como foi testado

- 108 testes automáticos aprovados no MySQL. Os de integração também passaram no TiDB, nas versões 8.5 e 7.5.
- Pacote montado com a ferramenta oficial da Vercel e executado separado do projeto, com o banco TiDB.
- Nesse pacote: início, conta de cliente, checkout, login do painel em duas etapas e envio de três fotos de 6 MB cada.
- Mais de 1.400 páginas e combinações de filtro abertas em cada versão do TiDB, loja e painel, sem erro.
- 947 consultas do catálogo comparadas entre MySQL e TiDB, com os mesmos produtos, preços e estoque.
- Compra completa com pagamento simulado, no computador, no tablet e no celular.
- Instalação antiga atualizada sem perder os produtos.

## O que não foi possível testar

- **A publicação nas suas contas** da Vercel e do TiDB Cloud. Só você tem acesso a elas. O teste usou o mesmo programa do TiDB, instalado aqui.
- **Mercado Pago, Melhor Envio e e-mail de verdade**, porque dependem das suas chaves.
- **Envio de fotos em um iPhone de verdade.** O teste imitou o comportamento do navegador dele.

## O que falta para funcionar totalmente

1. Publicar, seguindo o PDF do deploy.
2. Preencher os dados da loja e cadastrar os produtos reais.
3. Ligar e-mail, Mercado Pago e, se quiser, Melhor Envio.
4. Contratar o plano Pro da Vercel e o domínio.
5. Revisar os textos com um advogado.

A lista completa está em [O que falta configurar](PENDENCIAS.md).

# Entrega de 01/01/2027: alterações e respostas

## As 10 alterações

| Nº | Pedido | O que foi feito | O que falta com você |
| --- | --- | --- | --- |
| 1 | Configurar o SMTP | [Guia](CONFIGURAR-SERVICOS.md), parte 1, e botão **Enviar teste** no painel | Criar a conta no serviço e a chave |
| 2 | Conta no Mercado Pago | Guia, parte 3 | Abrir a conta |
| 3 | Entrega em Uberlândia por R$ 15 | **Pronto.** A regra já vem criada e pode ser mudada no painel | Confirmar o prazo de 1 a 3 dias úteis |
| 4 | Pix, cartão e boleto | Boleto programado, com botão de ligar. Pix e cartão já existiam. Guia, parte 4 | Criar as duas chaves |
| 5 | Sistemas de e-mail | Os 14 tipos de e-mail foram testados e funcionam. Veja abaixo | Criar a chave de SMTP |
| 6 | SPF, DKIM e DMARC | Guia, parte 2, e botão **Conferir domínio** no painel | Cadastrar os registros no domínio |
| 7 | Melhor Envio | Cotação, etiqueta no carrinho e rastreio pelo painel | Criar a conta e o token |
| 8 | Horários por dia | **Pronto.** Os sete dias aparecem na página Contato, com “Aberto 24 horas”. Cada dia é editável no painel | Nada |
| 9 | Luvas em Acessórios | **Pronto** | Cadastrar os produtos |
| 10 | Link da NEX7 STEP no rodapé | **Pronto.** O endereço é editável no painel | Nada |

Também criei no painel a aba **Configurações › Integrações**. Ela testa e-mail, domínio, Mercado Pago e Melhor Envio, e diz o que está errado.

## Os e-mails estão funcionando?

**O código, sim. O envio real, ainda não**, porque falta a chave de SMTP. Enviei os 14 tipos por um servidor de e-mail de teste, com conexão cifrada, e todos chegaram: pedido feito, pago, pago sem estoque, em separação, enviado, entregue, cancelado, troca ou devolução, troca de pontos, aviso de reposição, promoções, recuperação de senha, confirmação de e-mail e convite de funcionário.

**O site não recebe e-mails.** As mensagens da página Contato chegam no painel, em **Mensagens**. Para ler as respostas dos clientes, a loja precisa de uma caixa de entrada própria. Melhorei uma coisa: agora, quando o cliente responde a um aviso, a resposta vai para o e-mail da loja.

# Respostas às dúvidas

Preços e regras consultados em 01/01/2027. Confira antes de contratar.

## 1. Dá para usar a API oficial dos Correios (CWS)?

**Dá, mas não recomendo agora.** Ela exige **contrato** com os Correios e cartão de postagem. Sem contrato, não há acesso a preço, prazo nem etiqueta.

O Melhor Envio já entrega Correios e transportadoras sem contrato. A CWS passa a valer a pena quando a loja tiver volume para negociar uma tabela própria. Nessa hora, ela entra no lugar do Melhor Envio sem mudar o site para o cliente.

Fonte: [manual da API dos Correios](https://www.correios.com.br/atendimento/developers/arquivos/manual-para-integracao-correios-api).

## 2. O Mercado Pago é a melhor opção?

**Para começar, sim.** Ele já está integrado, não tem mensalidade, aceita Pix, cartão e boleto, e o cliente conhece a marca. Mas não é o mais barato em tudo:

| Serviço | Pix | Cartão à vista | Boleto | Quando vale |
| --- | --- | --- | --- | --- |
| **Mercado Pago** | 0,99% | 3,99% a 4,98%, conforme o prazo | Cerca de R$ 3,49 | Para começar |
| **Asaas** | Cerca de R$ 1,99 por venda | 2,99% + R$ 0,49 | Cerca de R$ 1,99 | Muito boleto ou vendas de valor alto |
| **Pagar.me** | 0,99% | 4,19% | Não consultado | Receber o cartão no dia seguinte |
| **Stripe** | 1,19%, só por convite | 3,99% + R$ 0,39 | R$ 3,45 | Vender para outros países |

As fontes divergem em alguns valores, e as taxas mudam. Peça a tabela da sua conta. Trocar de serviço exige programação, mas só em uma parte do código.

Fontes: [Mercado Pago](https://www.mercadopago.com.br/ferramentas-para-vender/check-out) e [comparativo de taxas](https://heropay.ai/guias/taxas-de-pagamento).

## 3. Precisa de CNPJ para usar a API do Mercado Pago?

**Não.** O Mercado Pago aceita a conta para negócio [com CPF ou CNPJ](https://www.mercadopago.com.br/blog/como-abrir-conta-pj-tendo-conta-pessoal), e ela dá acesso às chaves.

Mesmo assim, **recomendo o CNPJ**. Loja on-line precisa mostrar o CNPJ ou o CPF no site (Decreto 7.962/2013), emitir nota e separar o dinheiro da loja do seu. Veja com um contador se a loja cabe no MEI.

## 4. O site soma taxa de maquininha ao pedido?

**Não.** O cliente paga produtos, menos descontos, mais frete. As taxas do Mercado Pago saem do que a loja recebe.

Se você quiser cobrir esse custo, o caminho mais simples é colocá-lo no preço e manter o desconto no Pix, que já existe. A lei permite preço diferente por forma de pagamento (Lei 13.455/2017), desde que a diferença fique clara.

## 5. O valor do Pix é conferido? O cliente consegue mudar?

**É conferido, e o valor fica travado.**

1. O servidor calcula o total com os preços do banco. O que vem do navegador não muda o valor.
2. O QR Code é criado já com o valor exato do pedido.
3. Quando o pagamento é avisado, o site consulta o Mercado Pago e compara com o total.
4. Se o valor for menor, o pedido **não** vira “Pago” e aparece um alerta no painel.

Há testes automáticos que tentam pagar com valor trocado. Cartão e boleto seguem a mesma regra.

## 6. Como funciona a etiqueta de envio?

**É responsabilidade da loja.** Os Correios só transportam. Para cada pedido, a loja precisa de:

- embalagem fechada, com o peso e as medidas que foram informados;
- etiqueta com remetente, destinatário e código de rastreio;
- **nota fiscal** ou, para quem não é obrigado a emitir, a **Declaração de Conteúdo eletrônica (DC-e)**, [obrigatória desde 6 de abril de 2026](https://www.reformatributaria.com/brasil/correios-tornam-obrigatoria-a-declaracao-de-conteudo-eletronica-a-partir-de-abril-de-2026/). Veja com o contador qual é o seu caso;
- levar ao ponto de postagem.

**Já está junto da aplicação.** No pedido pago, a equipe informa o CPF do cliente e leva a etiqueta ao carrinho do Melhor Envio. O pagamento e a impressão são feitos no site deles. Deixei assim de propósito: o site nunca gasta dinheiro da loja sozinho. Na entrega de Uberlândia, não há etiqueta.

O passo a passo está no [guia](CONFIGURAR-SERVICOS.md), parte 6.

## 7. Dá para o cliente entrar com a conta do Google?

**Dá.** Não programei, porque você só perguntou. Seria assim:

1. Você cria um projeto no Google Cloud e me passa o nome do domínio. As duas chaves vão para a Vercel.
2. Eu acrescento o botão **Entrar com Google** nas telas de entrar e de criar conta.
3. Se o e-mail já tem conta na loja, o cliente confirma a senha uma vez, para ninguém tomar a conta de outra pessoa.
4. Quem entra pela primeira vez aceita os termos e informa o celular.

O site pediria só nome e e-mail. Com isso, o Google [não exige a análise mais demorada](https://support.google.com/cloud/answer/13463817), só a conferência da marca e do domínio. Valeria só para clientes: o painel continua com senha e verificação em duas etapas.

## 8. Plano para responder WhatsApp e e-mail sozinho

**Etapa 1. Sem programar.** No aplicativo WhatsApp Business, ative a mensagem de saudação, a de ausência e as respostas rápidas para tamanho, prazo, troca e endereço. Anote as 20 perguntas mais comuns. Elas são a base das próximas etapas.

**Etapa 2. Avisos automáticos no WhatsApp.**

1. Verificar a empresa na Meta, com o CNPJ.
2. Separar um número só para isso.
3. Criar e aprovar os modelos: pedido pago, enviado e peça que voltou.
4. Eu ligo os avisos do site à API oficial. Só recebe quem autorizou.

**Etapa 3. Atendimento por menu.** O cliente escreve e recebe opções: acompanhar pedido, trocas, tamanhos, endereço e falar com uma pessoa. O pedido só é mostrado depois de confirmar o código e o e-mail. As conversas aparecem no painel, e a equipe assume quando quiser.

**Etapa 4. E-mail.** As mensagens do site e da caixa de entrada entram na mesma tela. O cliente recebe na hora a confirmação de que a mensagem chegou, e o site sugere uma resposta pronta. No começo, a equipe aprova antes de enviar.

**Etapa 5. Inteligência artificial, se fizer falta.** Ela responde dúvidas livres usando só as políticas e o catálogo. Nunca dá desconto, nunca promete prazo e nunca aprova reembolso. Na dúvida, chama uma pessoa.

**Custo da Meta:** cerca de R$ 0,32 por mensagem de promoção e R$ 0,035 por aviso ou resposta, com 1.000 respostas grátis por mês. São [valores de terceiros](https://hootspy.com/blog/precos-whatsapp-business-platform-outubro-2026): confira na página da Meta.

Recomendo fazer a etapa 1 já, e a 2 quando a loja passar a vender todo dia.

## 9. O site usa cookies?

**Sim, só os necessários.** Nenhum é de propaganda ou rastreamento. Por isso não há o aviso de “aceitar cookies”, e a política de privacidade já explica todos.

| Cookie | Para que serve | Duração |
| --- | --- | --- |
| `__Host-seven` | Carrinho e conta aberta | 30 dias |
| `__Host-seven-csrf` | Impede que outro site envie formulários no lugar do cliente | Até fechar o navegador |
| `__Host-seven-termos` | Lembra que a pessoa aceitou os termos | 1 ano |
| `__Secure-seven-painel` | Entrada da equipe no painel | 30 minutos parado |

O site também anota, só até fechar a aba, que o aviso “Comprar sem conta?” já apareceu. Se um dia você instalar Google Analytics ou o pixel da Meta, aí o aviso de cookies passa a ser obrigatório.

## 10. O site segue as normas de acessibilidade?

**Quase todo, mas ainda não por completo.** Comparei com as WCAG 2.2, nível AA, que são a base da norma brasileira [ABNT NBR 17225](https://agenciagov.ebc.com.br/noticias/202503/com-apoio-do-governo-federal-nova-norma-tecnica-da-abnt-e-instituida-para-impulsionar-acessibilidade-digital-no-brasil). A Lei Brasileira de Inclusão (artigo 63) pede sites acessíveis às empresas. Como você pediu, **não mudei nada**.

Foram 40 telas, da loja e do painel, no computador e no celular, com verificador automático e testes de teclado e zoom.

**O que já atende:** contraste, textos das imagens, uso só com teclado, atalho “Pular para o conteúdo”, zoom de 400% sem cortar, erros ligados ao campo, rótulos nos formulários e a opção de reduzir movimento.

**O que falta corrigir:**

| Prioridade | Onde | Problema | Critério |
| --- | --- | --- | --- |
| 1 | Página inicial | Os banners passam sozinhos e não há botão de pausar | 2.2.2 |
| 2 | Todas as páginas da loja | A tela mostra “Carrinho 1”, e o nome lido por programas é “Carrinho, 1 item”. Quem usa comando de voz pode não acertar o botão | 2.5.3 |
| 3 | Campo de busca | O destaque ao chegar pelo teclado é fraco | 2.4.7 |
| 4 | Formulários | Alguns erros são confusos, como “Demasiado pequeno: esperava que…” | 3.3.3 |
| 5 | Painel no celular | O botão “Ver o site” fica sem nome para o leitor de tela | 2.4.4 |
| 6 | Painel no celular | Uma tabela larga da tela inicial não rola pelo teclado | 2.1.1 |
| 7 | Listas de produtos | Os títulos pulam um nível | Boa prática |

São correções pequenas, sem mudar o visual. Posso fazer na próxima entrega. Nenhum verificador automático substitui o teste com uma pessoa que usa leitor de tela.

# Testes desta entrega

| O que | Resultado |
| --- | --- |
| Testes automáticos | 117 no MySQL e nas duas versões do TiDB, todos aprovados |
| Telas | 59 em 5 larguras, de 320 a 1920 pixels, sem conteúdo cortado |
| Links | 506, nenhum quebrado |
| Páginas com filtros | 6.009, sem erro |
| Compra completa | No computador, no tablet e no celular, com pagamento simulado |
| E-mails | Os 14 tipos recebidos por um servidor de teste |
| Pacote da Vercel | Montado com a ferramenta oficial e aberto com o banco TiDB |
| Dependências | Nenhuma falha conhecida |

## Segurança

Revisei todo o código novo. Não há falha conhecida de invasão, de injeção de código, de preço alterado ou de chave exposta. Cinco pontos apareceram na revisão e **já foram corrigidos**:

1. **Pagar um pedido cancelado.** Um link guardado continuava valendo por dias e permitia usar um cupom duas vezes. Agora, cancelar fecha a página de pagamento, e a equipe recebe um alerta se o dinheiro chegar mesmo assim.
2. **Etiqueta em dobro.** Dois cliques ao mesmo tempo criam uma só.
3. **Etiqueta trocada.** Duas pessoas no mesmo pedido não apagam mais a etiqueta uma da outra.
4. **Boleto pago na sexta.** O pedido podia ser cancelado antes de o banco avisar. O prazo de espera passou para 5 dias.
5. **Boleto vencido.** O botão some e a página explica o que fazer.

## O que não foi possível testar

- **Mercado Pago, Melhor Envio e Resend de verdade**, porque faltam as chaves. O Melhor Envio é o que mais precisa de atenção: não consegui abrir a documentação deles daqui, e usei um servidor que imita as respostas. Faça a primeira etiqueta com calma, conferindo os dados no carrinho antes de pagar.
- **A conferência de SPF, DKIM e DMARC em um domínio real.** A rede daqui bloqueia essa consulta.
- **Leitor de tela com uma pessoa.**

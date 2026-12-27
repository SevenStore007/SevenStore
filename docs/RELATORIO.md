# Relatório da entrega

Alterações pedidas em 26/12/2026, o que foi verificado e as melhorias sugeridas.

## O que foi feito

| Nº | Pedido | Resultado |
| --- | --- | --- |
| 1 | Tirar os textos da faixa preta | O letreiro “Seven Store, Streetwear, Hip hop” e a frase sobre a lista saíram. Mais Vendidos continua |
| 2 | WhatsApp e e-mail ao lado do TikTok | Feito. Enquanto não houver número e e-mail cadastrados, levam à página de contato |
| 3 | “Site feito pela NEX7 STEP” | Feito, com o 7 em `#6B1FAD`, sobre fundo branco para a cor ficar legível no rodapé escuro |
| 4 | Endereço pelo CEP | Rua, bairro, cidade e UF se preenchem e ficam travados. O servidor também confere |
| 5 | Conversa do pedido no WhatsApp | Leva produtos, pagamento, envio, endereço, frete e total |
| 5 | Aviso para quem compra sem conta | Janela ao iniciar o checkout e aviso fixo na página |
| 5 | Notificações da entrega | Aba **Avisos** na conta, contador no topo, etapas no pedido e e-mail em cada etapa |
| 6 | Promoções para quem autorizou | Em **Novidades › Nova mensagem**, por e-mail e WhatsApp, com cupom e link |
| 7 | LGPD e termos | Termos de uso, privacidade, frete e trocas publicados. Aceite no cadastro e na entrada |
| 8 | Celular | Menu e banners arrastáveis, banners mais baixos, rodapé 38% menor, topo que se esconde ao descer |
| 9 | Tutorial de deploy | [Publicar com GitHub, Vercel e TiDB](DEPLOY-VERCEL.md). Para servidor próprio, [DEPLOY.md](DEPLOY.md) |
| 10 | Tutorial de Pix e cartão | [PAGAMENTOS.md](PAGAMENTOS.md) |
| 11 | Pendências | [PENDENCIAS.md](PENDENCIAS.md) |
| 12 | Responder mensagens | Botões para responder por WhatsApp e por e-mail. O chat fica para o futuro |
| | Quatro textos da página inicial | Trocados pelos que você enviou, com “Mercado Pago” no lugar do nome da validação |

Também foi feito, porque era preciso para os itens acima:

- Tela **Endereços do site** no painel, com botão de copiar, e sugestões no campo de link dos banners.
- Opção **Entrega feita pela loja** nas regras de frete.
- Situação “Agendado” e “Encerrado” em banners, cupons e promoções.
- Botão para remover os dados pessoais de quem comprou sem conta, quando a pessoa pedir.

As regras de negócio e os requisitos, numerados, estão em [REQUISITOS.md](REQUISITOS.md).

## Como ficam algumas regras

- **Quem compra sem conta** vê o pagamento e o resumo, e recebe os e-mails de pedido feito e pago. Não vê as etapas da entrega nem o rastreio, e não recebe os avisos delas. Depois, pode criar uma conta e guardar o pedido nela.
- **CEP que vale para a cidade toda** não informa rua e bairro. Nesse caso, esses dois campos ficam abertos. Se a consulta de CEP estiver fora do ar, o cliente digita tudo.
- **WhatsApp das promoções** não sai sozinho: o site prepara cada conversa e a equipe aperta enviar. O envio automático exige a API oficial do WhatsApp.
- **Mudou os termos ou a privacidade?** Os clientes aceitam de novo na próxima vez que entrarem.

## Segurança

| Ponto pedido | Situação |
| --- | --- |
| SQL injection | Protegido. Todos os valores vão separados do comando. Coberto por teste |
| Prompt injection | Não se aplica: o site não usa inteligência artificial |
| Acesso à área da equipe | Senha, verificação em duas etapas, bloqueio após erros e permissão conferida em cada rota. Um teste passa por todas as rotas com cada perfil |
| Acesso ao banco | Conexão cifrada e senha própria. No Docker, o banco não fica exposto na internet e o usuário só alcança o banco da loja |
| RLS desligado | Não se aplica. RLS é um recurso de bancos acessados direto pelo navegador, como o Supabase. Aqui o navegador nunca fala com o banco: tudo passa pelo servidor, que confere o dono de cada dado |
| Segredo no front-end | Nenhum. As chaves ficam só no `.env`, que não vai para o site nem para o GitHub |
| Permissão no front-end | A permissão é conferida no servidor. Esconder botões é só conforto |
| Sem limite de tentativas | Há limite geral e limites menores em login, cadastro, cupom, CEP, formulários e envio de promoções |
| Webhook sem assinatura | O aviso sem assinatura correta é recusado, e o valor é conferido no Mercado Pago |

O modo de produção também foi testado: cookies seguros, HTTPS obrigatório e arquivos internos inacessíveis. Nenhum sistema é invulnerável.

## LGPD

O site tem os recursos que a lei pede: aviso claro, aceite registrado com data e versão, autorização separada para propaganda, cancelamento em toda mensagem, cópia e exclusão dos dados, e registro do que a equipe faz. Os cookies são só os necessários, por isso não há aviso de cookies.

Isso não é um parecer jurídico. Para estar em ordem, a loja ainda precisa preencher os dados da empresa, definir quem responde pelos dados pessoais e revisar os textos com um advogado.

## Testes

- 84 testes automáticos, todos aprovados.
- 53 telas em 5 larguras, de 320 a 1920 pixels, sem conteúdo saindo da tela.
- Compra completa no computador, no tablet e no celular.
- 434 links, nenhum quebrado.
- Nenhuma falha conhecida nas dependências de produção.

**Não foi possível testar** Mercado Pago, Melhor Envio e envio de e-mail reais, porque dependem das chaves da loja. Das três lojas de referência, só a Boneti carregou completa no celular; Bappe e Kenzo apareceram sem o visual, então a comparação com elas usou o que você descreveu.

## Melhorias para o futuro

**Combinadas com você**

1. Confirmação de pagamento e etapas do pedido pelo **WhatsApp automático**. O e-mail já funciona. Precisa da API oficial (WhatsApp Business Platform), com número verificado, modelos de mensagem aprovados e custo por conversa.
2. **Chat** no site, com as conversas reunidas no painel.

**Sugestões, em ordem de prioridade**

1. Comprar a etiqueta e puxar o rastreio pelo Melhor Envio, dentro do painel.
2. Emitir a nota fiscal pelo painel.
3. Lembrar por e-mail quem deixou o carrinho pela metade, só com autorização.
4. Lista de favoritos.
5. Limite de uso de cupom por cliente e cupom de primeira compra.
6. Pedir uma corrida de entrega por aplicativo direto do painel.
7. Relatório de visitas, com ferramenta que respeite a LGPD.
8. Catálogo sincronizado com o Instagram e o Google.

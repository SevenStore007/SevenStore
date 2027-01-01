# Regras de negócio e requisitos

Lista do que a loja decide (regras de negócio), do que ela faz (requisitos funcionais) e de como ela precisa funcionar (requisitos não funcionais). A explicação detalhada das regras está em [REGRAS.md](REGRAS.md).

## Regras de negócio

### Preço e desconto

| Código | Regra |
| --- | --- |
| RN01 | O preço do produto é o menor entre o cheio, o promocional e o da maior promoção ativa. Promoções não se somam |
| RN02 | O cupom vale sobre a soma dos produtos e nunca passa dela. Só funciona dentro da validade, do valor mínimo e do limite de usos |
| RN03 | O desconto do Pix vale sobre os produtos, já com o cupom. Não vale sobre o frete |
| RN04 | Todo valor é calculado no servidor. Se preço, cupom ou frete mudar durante a compra, o cliente vê o novo total e confirma de novo |

### Frete e entrega

| Código | Regra |
| --- | --- |
| RN05 | As opções de envio dependem do CEP, do peso e do valor da compra. Sem opção para o CEP, a compra pelo site não é concluída |
| RN06 | Com o Melhor Envio ligado, ele calcula os Correios, e das regras do painel só aparecem as entregas da própria loja. Se ele falhar, valem todas as regras do painel |
| RN07 | O frete grátis geral vale para a opção mais barata, quando os produtos, já com cupom, alcançam o valor definido |
| RN08 | O CEP define rua, bairro, cidade e UF. Para mudar, o cliente troca o CEP. O que o CEP não informa fica aberto |

### Pedido e pagamento

| Código | Regra |
| --- | --- |
| RN09 | O carrinho não reserva peças. A reserva começa quando o pedido é confirmado e dura o prazo definido no painel (30 minutos no início) |
| RN10 | Pedido do site sem pagamento no prazo é cancelado sozinho, e as peças voltam ao estoque. Se o pagamento chegar depois, o pedido volta a valer; sem estoque, a equipe recebe um alerta |
| RN11 | O pedido só vira “Pago” com a confirmação do Mercado Pago ou da equipe. O valor pago precisa cobrir o total |
| RN12 | O status segue uma ordem: aguardando pagamento, pago, em separação, enviado e entregue. Etapas depois do pagamento podem ser puladas, mas não desfeitas |
| RN13 | O cliente cancela sozinho só antes de pagar. Depois, quem cancela é a loja |
| RN14 | Cancelar um pedido pago não devolve o dinheiro. O pedido fica com um alerta até o reembolso |
| RN15 | A soma dos reembolsos nunca passa do total do pedido |

### Estoque

| Código | Regra |
| --- | --- |
| RN16 | O estoque é controlado por tamanho e cor, e nunca fica negativo |
| RN17 | Dois clientes não compram a mesma última peça |
| RN18 | Toda mudança no estoque fica registrada com motivo, saldo e responsável |
| RN19 | Produto sem estoque continua no site como “Fora de estoque” |

### Troca e devolução

| Código | Regra |
| --- | --- |
| RN20 | O cliente tem 7 dias, contados do recebimento, para desistir da compra feita pelo site. A equipe confere o prazo: o sistema não bloqueia pedidos fora dele |
| RN21 | A troca ou devolução pode ser pedida depois do envio, por item e quantidade. A mesma peça não entra em duas solicitações |
| RN22 | A troca é pelo mesmo produto, em outro tamanho ou cor |
| RN23 | O pedido só vira “Devolvido” quando todas as peças voltam, ou quando a equipe marca |

### Cliente e comunicação

| Código | Regra |
| --- | --- |
| RN24 | É possível comprar sem conta. As etapas da entrega, o rastreio e os avisos são só de quem tem conta. Antes de finalizar, o site avisa |
| RN25 | Quem comprou sem conta pode guardar o pedido em uma conta depois. Um pedido que já tem dono não muda |
| RN26 | O cadastro e a entrada exigem o aceite dos termos e da privacidade. Se o texto mudar, o aceite é pedido de novo |
| RN27 | Promoções só vão para quem autorizou, e toda mensagem leva o link para cancelar |
| RN28 | Só avalia quem recebeu o produto, uma vez por produto em cada pedido. A avaliação aparece depois de aprovada |
| RN29 | A conta com pedido em andamento não pode ser excluída. Depois da exclusão, os pedidos ficam sem os dados pessoais |

### Pontos e reposição

| Código | Regra |
| --- | --- |
| RN35 | Só ganha pontos quem compra com a conta aberta. A conta é feita sobre os produtos, sem o frete, por faixa completa de valor |
| RN36 | Os pontos entram sozinhos quando o pagamento é confirmado, e saem se a compra for cancelada, devolvida ou reembolsada |
| RN37 | A regra vale para os próximos pedidos. O que já foi comprado segue a regra do dia da compra |
| RN38 | O cupom trocado por pontos vale uma vez e só na conta de quem trocou |
| RN39 | A loja pode desligar o programa inteiro ou só as trocas. O saldo dos clientes fica guardado |
| RN40 | Produto fora de estoque não é vendido, fica no fim das listas e aceita pedido de aviso |
| RN41 | Quem pediu aviso é informado uma vez quando a peça volta. O aviso não reserva a peça |
| RN42 | A entrega em Uberlândia custa R$ 15 fixos, com qualquer peso. O valor muda no painel |
| RN43 | O boleto só aparece quando a loja liga. As peças ficam reservadas até 5 dias depois do vencimento |
| RN44 | A etiqueta só vai ao carrinho do Melhor Envio com o pedido pago, e uma vez por pedido. O site nunca paga a etiqueta sozinho |
| RN45 | O CPF usado na etiqueta não fica gravado na loja |

### Loja e equipe

| Código | Regra |
| --- | --- |
| RN30 | “Mais vendidos” é formado só por vendas confirmadas. Ninguém digita esse número |
| RN31 | O site mostra até 3 banners ativos. Banners, cupons e promoções começam e terminam sozinhos nas datas definidas |
| RN32 | Cada funcionário só faz o que o seu perfil permite. A mudança vale na hora |
| RN33 | Sempre existe pelo menos um proprietário ativo |
| RN34 | Desconto em venda manual e reembolso exigem permissão própria |

## Requisitos funcionais

Situação: **Pronto** funciona hoje. **Falta a chave** está programado, mas depende de uma conta ou senha da loja para funcionar de verdade. **Futuro** ainda não foi feito.

### Loja

| Código | O sistema deve permitir | Situação |
| --- | --- | --- |
| RF01 | Ver produtos por categoria, subcategoria, marca, lançamentos, mais vendidos e promoções | Pronto |
| RF02 | Buscar, filtrar por categoria, cor, tamanho, marca e preço, e ordenar | Pronto |
| RF03 | Ver o produto com até 5 fotos, ampliação, foto por cor, medidas, parcelas e similares | Pronto |
| RF04 | Montar o carrinho, mudar quantidades e usar cupom | Pronto |
| RF05 | Calcular o frete pelo CEP no produto, no carrinho e no checkout | Pronto |
| RF06 | Preencher o endereço pelo CEP | Pronto |
| RF07 | Pagar com Pix | Falta a chave |
| RF08 | Pagar com cartão de crédito ou débito | Falta a chave |
| RF09 | Comprar ou tirar dúvidas pelo WhatsApp, com os dados já escritos | Pronto, depois de cadastrar o número |
| RF10 | Comprar sem conta, com aviso sobre o acompanhamento | Pronto |
| RF11 | Mandar mensagem pela página de contato e se inscrever nas novidades | Pronto |
| RF12 | Ler avaliações, termos e políticas | Pronto |

### Conta do cliente

| Código | O sistema deve permitir | Situação |
| --- | --- | --- |
| RF13 | Criar conta, entrar, sair e trocar a senha | Pronto |
| RF14 | Confirmar o e-mail e recuperar a senha por e-mail | Falta a chave |
| RF15 | Ver os pedidos, as etapas da entrega e o rastreio | Pronto |
| RF16 | Receber avisos na conta | Pronto |
| RF17 | Receber avisos por e-mail | Falta a chave |
| RF18 | Guardar até 10 endereços | Pronto |
| RF19 | Pedir troca ou devolução e avaliar compras | Pronto |
| RF20 | Baixar os próprios dados e excluir a conta | Pronto |

### Painel da equipe

| Código | O sistema deve permitir | Situação |
| --- | --- | --- |
| RF21 | Cadastrar, editar, duplicar, ocultar e excluir produtos, com fotos, tamanhos e cores | Pronto |
| RF22 | Organizar categorias, marcas, cores, tamanhos e a ordem do menu | Pronto |
| RF23 | Registrar entrada, saída e ajuste de estoque, com histórico e alerta de estoque baixo | Pronto |
| RF24 | Acompanhar pedidos, mudar o status, informar o rastreio e abrir o endereço no mapa | Pronto |
| RF25 | Registrar vendas do WhatsApp e da loja física | Pronto |
| RF26 | Resolver trocas e devoluções | Pronto |
| RF27 | Reembolsar pagamentos feitos pelo site | Falta a chave |
| RF28 | Gerenciar banners, promoções, cupons e regras de frete, inclusive a entrega da loja | Pronto |
| RF29 | Calcular Correios e transportadoras pelo Melhor Envio | Falta a chave |
| RF30 | Moderar e responder avaliações | Pronto |
| RF31 | Ler mensagens e abrir a resposta no WhatsApp ou no e-mail | Pronto |
| RF32 | Enviar promoções por e-mail a quem autorizou | Falta a chave |
| RF33 | Preparar as conversas de promoção no WhatsApp a quem autorizou | Pronto |
| RF34 | Ver relatórios de vendas, produtos, cupons e equipe, e baixar em planilha | Pronto |
| RF35 | Consultar clientes e remover dados pessoais a pedido | Pronto |
| RF36 | Cadastrar funcionários, perfis e permissões, e consultar o registro de ações | Pronto |
| RF37 | Editar os dados da loja, o pagamento, o frete e as políticas | Pronto |
| RF38 | Copiar os endereços das páginas do site | Pronto |

### Pontos e reposição

| Código | O sistema deve permitir | Situação |
| --- | --- | --- |
| RF41 | Ganhar pontos nas compras e ver o saldo e o extrato | Pronto |
| RF42 | Trocar pontos por cupons e brindes | Pronto |
| RF43 | Definir a regra dos pontos e cadastrar os prêmios no painel | Pronto |
| RF44 | Ligar e desligar o programa de pontos e as trocas | Pronto |
| RF45 | Entregar brindes, cancelar trocas e ajustar pontos com motivo | Pronto |
| RF46 | Marcar um produto como fora de estoque e voltar a vender | Pronto |
| RF47 | Pedir aviso de reposição por produto, tamanho e cor | Pronto |
| RF48 | Receber o aviso de reposição por e-mail | Falta a chave |
| RF49 | Preparar o aviso de reposição no WhatsApp para a equipe enviar | Pronto |
| RF50 | Pagar com boleto | Falta a chave |
| RF51 | Levar a etiqueta ao carrinho do Melhor Envio e buscar o rastreio | Falta a chave |
| RF52 | Testar e-mail, domínio, Mercado Pago e Melhor Envio pelo painel | Pronto |
| RF53 | Mudar o horário de cada dia e o link da NEX7 STEP no rodapé | Pronto |

### Futuro

| Código | O sistema deve permitir | Situação |
| --- | --- | --- |
| RF39 | Mandar confirmação de pagamento e etapas do pedido pelo WhatsApp, sozinho | Futuro |
| RF40 | Conversar com o cliente por um chat dentro do painel | Futuro |

## Requisitos não funcionais

| Código | Tipo | Requisito |
| --- | --- | --- |
| RNF01 | Segurança | Senhas guardadas com Argon2id, de um jeito que nem a loja consegue ler. Mínimo de 10 caracteres |
| RNF02 | Segurança | Painel com verificação em duas etapas obrigatória e bloqueio de 15 minutos depois de 5 senhas erradas |
| RNF03 | Segurança | O painel sai sozinho depois de 30 minutos parado e, em qualquer caso, depois de 12 horas |
| RNF04 | Segurança | Permissão conferida no servidor em cada ação. Esconder um botão não conta como proteção |
| RNF05 | Segurança | Proteção contra SQL injection, código malicioso em textos (XSS), envio forjado de formulários (CSRF) e arquivos perigosos |
| RNF06 | Segurança | Limite de tentativas em toda a loja, mais rígido em login, cadastro, cupom e formulários |
| RNF07 | Segurança | Chaves e senhas só nas variáveis da hospedagem ou no arquivo `.env`. Nunca no navegador nem no GitHub |
| RNF08 | Segurança | Dados de cartão nunca passam pelo site. Avisos de pagamento só com assinatura válida |
| RNF09 | Segurança | HTTPS obrigatório no site publicado. Banco com senha própria e conexão cifrada |
| RNF10 | Privacidade | Seguir a LGPD: aceite com data e versão, autorização separada para propaganda, cópia e exclusão dos dados, e só cookies necessários |
| RNF11 | Rastreabilidade | Ações da equipe registradas com pessoa, data, IP e o que mudou, sem guardar senhas |
| RNF12 | Confiabilidade | Pedido, estoque e pagamento gravados juntos: ou tudo acontece, ou nada muda. Repetir o envio não duplica o pedido |
| RNF13 | Confiabilidade | Se o banco cair, o site mostra uma mensagem e volta sozinho quando ele voltar |
| RNF14 | Confiabilidade | Se o Melhor Envio ou a consulta de CEP falhar, a compra continua por um caminho alternativo |
| RNF15 | Backup | Cópia diária do banco. No TiDB, guardada por 1 dia no plano grátis e por 14 com limite de gasto. No Docker, 14 dias |
| RNF16 | Responsividade | Funcionar em telas de 320 a 1920 pixels, sem conteúdo cortado |
| RNF17 | Acessibilidade | Uso pelo teclado, textos para leitor de tela, foco visível e respeito a quem prefere menos animação |
| RNF18 | Desempenho | Fotos convertidas para WebP em vários tamanhos, carregadas aos poucos, e arquivos guardados no navegador |
| RNF19 | Aparência | Preto, branco e cinza. Verde só no WhatsApp, nos descontos e nas confirmações. Vermelho só em erros e exclusões. Roxo só no 7 da NEX7 STEP |
| RNF20 | Compatibilidade | Node.js 22 ou 24, com MySQL 8 ou TiDB. O XAMPP não serve, porque usa MariaDB |
| RNF21 | Manutenção | Código separado em camadas (MVC), banco com migrações e testes automáticos |
| RNF22 | Hospedagem | Funciona em servidor próprio (Docker) ou em funções (Vercel), com várias cópias do site ao mesmo tempo |
| RNF23 | Idioma | Tudo em português do Brasil, valores em real e horário de Brasília |
| RNF24 | Hospedagem | Na Vercel, as rotinas automáticas rodam junto com as visitas e uma vez por dia. A cada minuto, só no plano Pro |

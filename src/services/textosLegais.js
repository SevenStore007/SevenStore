// Modelos dos textos legais, usados enquanto a loja não publica os seus em Configurações › Políticas.
// Descrevem o que este sistema faz de verdade: ao mudar o sistema, revise os textos.
import { sha256 } from '../utils/cripto.js';
import { telefone } from '../utils/formatos.js';

const termos = `Estes termos valem para quem navega, cria conta ou compra em {site}. Ao marcar o aceite ou concluir uma compra, você concorda com eles.

## 1. Quem somos

{loja}, CNPJ {cnpj}, com endereço em {endereco}. Contato: {email} e WhatsApp {whatsapp}.

## 2. Sua conta

- Você pode comprar com ou sem conta. As etapas da entrega e os avisos do pedido ficam disponíveis só para quem compra com conta.
- Informe dados verdadeiros e mantenha a senha em segredo. O que for feito com a sua senha é de sua responsabilidade.
- Menores de 18 anos só podem comprar com a participação dos pais ou responsáveis. Itens de tabacaria são proibidos para menores de 18 anos.

## 3. Produtos e preços

- As fotos mostram as peças da forma mais fiel possível. As cores podem variar conforme a tela.
- Vale o preço mostrado no momento em que você confirma o pedido.
- As peças ficam reservadas durante o prazo de pagamento. Sem pagamento no prazo, o pedido é cancelado e nada é cobrado.
- Cupons têm regras próprias de validade, valor mínimo e limite de uso.

## 4. Pagamento

O pagamento é processado pelo Mercado Pago. Os dados do cartão são digitados na página dele e nunca passam pelo nosso site. O pedido só é separado depois da confirmação do pagamento.

## 5. Entrega

O valor e o prazo aparecem antes da compra, de acordo com o CEP. Confira o endereço antes de confirmar. Os detalhes estão na Política de frete.

## 6. Desistência, troca e defeito

Você tem 7 dias, contados do recebimento, para desistir da compra feita pelo site. Os detalhes estão em Trocas e devoluções.

## 7. Programa de pontos

Quando o programa estiver ativo, as compras feitas com a conta aberta geram pontos, conforme a regra mostrada na página Pontos. Os pontos não valem dinheiro, não podem ser vendidos nem passados para outra pessoa, e são retirados se a compra for cancelada ou devolvida. A loja pode mudar os prêmios e a regra, ou encerrar o programa, avisando antes no site.

## 8. Uso do site

É proibido tentar acessar áreas restritas, usar robôs que prejudiquem o site, publicar conteúdo ofensivo ou falso nas avaliações e usar dados de outra pessoa. Podemos bloquear contas que descumpram estas regras.

## 9. Marcas e imagens

O nome, a logo, as fotos e os textos do site não podem ser usados sem autorização. As marcas dos produtos pertencem aos seus donos.

## 10. Mudanças nestes termos

Se os termos mudarem, pediremos um novo aceite quando você entrar na conta. Para compras já feitas, valem os termos aceitos na época.

## 11. Lei e foro

Valem as leis brasileiras, em especial o Código de Defesa do Consumidor. Qualquer disputa pode ser levada ao foro da cidade onde você mora.`;

const privacidade = `Esta política explica quais dados pessoais usamos, para quê e quais são os seus direitos pela Lei Geral de Proteção de Dados (Lei 13.709/2018, a LGPD).

## 1. Quem cuida dos seus dados

{loja}, CNPJ {cnpj}, é a controladora dos dados. Para qualquer assunto sobre dados pessoais, escreva para {email} ou use a página de contato com o assunto “Meus dados (LGPD)”.

## 2. Dados que usamos e para quê

- Cadastro: nome, e-mail, celular e senha (guardada de forma embaralhada, que nem nós conseguimos ler). Serve para criar a sua conta e identificar você. Base legal: execução de contrato.
- Compra e entrega: nome, contato, endereço, itens e valores. Serve para vender, entregar, trocar e emitir documentos fiscais. Base legal: execução de contrato e obrigação legal.
- Pagamento: recebemos só a situação, o valor e o código do pagamento. Não recebemos nem guardamos o número do cartão. Base legal: execução de contrato.
- Mensagens e avaliações: o que você escreve para nós. Base legal: execução de contrato e legítimo interesse em atender você.
- Novidades: nome, e-mail e WhatsApp, só se você autorizar. Base legal: consentimento.
- Aviso de reposição: nome e o e-mail ou WhatsApp que você deixar, só para avisar que a peça chegou. Base legal: consentimento.
- Programa de pontos: pontos ganhos e trocados. Base legal: execução de contrato.
- Segurança: endereço IP e registros de acesso, para evitar fraude e invasão. Base legal: legítimo interesse e obrigação legal.

## 3. Com quem compartilhamos

Compartilhamos só o necessário para o serviço funcionar:

- Mercado Pago, para processar o pagamento.
- Correios, transportadoras, serviços de cálculo de frete e entregadores, para levar o pedido.
- Empresas de hospedagem e de envio de e-mail, que guardam ou transmitem os dados em nosso nome.
- ViaCEP, que recebe apenas o número do CEP para completar o endereço.
- WhatsApp, quando você inicia uma conversa ou autoriza receber novidades por lá.
- Autoridades, quando a lei exigir.

Não vendemos os seus dados. Alguns desses fornecedores podem guardar dados fora do Brasil, com as garantias previstas na LGPD.

## 4. Cookies

Usamos apenas cookies necessários: um mantém o carrinho e a sua conta aberta, outro protege os formulários e outro lembra que você já aceitou os termos. Não usamos cookies de publicidade nem de rastreamento. Por isso, não pedimos autorização de cookies.

## 5. Por quanto tempo guardamos

- Conta: enquanto ela existir. Você pode excluí-la quando quiser.
- Pedidos: pelo prazo exigido pelas leis fiscais e de defesa do consumidor. Depois da exclusão da conta, eles ficam sem o seu nome, contato e endereço.
- Novidades: até você cancelar.
- Aviso de reposição: apagado até 90 dias depois do aviso.

## 6. Seus direitos

Você pode, sem custo:

- saber se usamos os seus dados e receber uma cópia deles;
- corrigir dados errados ou desatualizados;
- pedir a exclusão ou a anonimização;
- retirar a autorização das novidades, pelo link que vai em toda mensagem;
- pedir informações sobre com quem compartilhamos;
- reclamar à Autoridade Nacional de Proteção de Dados (ANPD).

Em Minha conta › Meus dados, você baixa os seus dados e exclui a conta na hora. Para os outros pedidos, fale conosco.

## 7. Como protegemos

O site usa conexão cifrada, senhas protegidas, acesso da equipe com verificação em duas etapas, permissões por cargo e registro das ações da equipe. Se houver um incidente com risco para você, avisaremos você e a ANPD.

## 8. Crianças e adolescentes

O site não é voltado a crianças. Compras de menores de 18 anos precisam da participação dos responsáveis.

## 9. Mudanças nesta política

Se esta política mudar, pediremos um novo aceite quando você entrar na conta.`;

const frete = `## Como calculamos

Digite o CEP na página do produto ou no carrinho para ver as opções, o valor e o prazo antes de comprar.

## Quem entrega

As entregas são feitas pelos Correios e pelos nossos entregadores. As opções disponíveis dependem do seu CEP.

## Prazo

O prazo é contado em dias úteis, a partir da confirmação do pagamento, e já aparece na opção que você escolher.

## Acompanhamento

Quem compra com conta acompanha cada etapa em Minha conta e recebe os avisos por e-mail. Quando houver código de rastreio, ele aparece no pedido.

## Endereço e recebimento

- Confira o endereço e o número antes de confirmar a compra.
- Se ninguém puder receber ou o endereço estiver errado, o pedido pode voltar para a loja. Nesse caso, falaremos com você para combinar um novo envio.
- Se a embalagem chegar aberta ou danificada, recuse o recebimento e fale com a gente.

## Atraso

Se o pedido passar do prazo, fale conosco pelo WhatsApp {whatsapp} ou pelo e-mail {email}.`;

const trocas = `## Desistência em até 7 dias

Comprou pelo site e mudou de ideia? Você tem 7 dias, contados do recebimento, para desistir. Devolvemos todo o valor pago, inclusive o frete, e o envio da devolução fica por nossa conta.

## Troca de tamanho, cor ou modelo

{prazo_troca} A peça precisa estar sem uso, sem lavagem e com a etiqueta. A troca depende do estoque.

## Peça com defeito

Você tem até 90 dias, contados do recebimento, para avisar sobre um defeito. Mande fotos com a solicitação. Depois da análise, você escolhe entre outra peça, o dinheiro de volta ou um desconto, nos termos do Código de Defesa do Consumidor.

## Como pedir

- Com conta: entre em Minha conta, abra o pedido e clique em “Pedir troca ou devolução”.
- Sem conta: abra o pedido pelo link do e-mail de confirmação ou fale com a gente pelo WhatsApp {whatsapp}.

Espere a nossa resposta antes de enviar a peça. Ela traz as instruções de envio.

## Reembolso

O dinheiro volta pelo mesmo meio do pagamento, depois que a peça chega e é conferida. No cartão, o prazo para aparecer na fatura depende do banco.`;

export const MODELOS = { politica_termos: termos, politica_privacidade: privacidade, politica_frete: frete, politica_trocas: trocas };

/** O texto publicado pela loja ou, se não houver, o modelo. */
const bruto = (cfg, chave) => cfg[chave] || MODELOS[chave];

export function textoLegal(cfg, chave, site) {
  const falta = 'a preencher';
  const valores = {
    loja: cfg.razao_social || cfg.nome, cnpj: cfg.cnpj || falta, email: cfg.email || falta, endereco: cfg.endereco || falta, site,
    whatsapp: cfg.whatsapp ? telefone(cfg.whatsapp) : falta,
    prazo_troca: cfg.prazo_troca_dias ? `Você pode pedir a troca em até ${cfg.prazo_troca_dias} dias depois do recebimento.` : 'Fale com a gente para combinar a troca.'
  };
  return bruto(cfg, chave).replace(/\{(\w+)\}/g, (tudo, nome) => Object.hasOwn(valores, nome) ? valores[nome] : tudo);
}

/** Muda sozinha quando o texto dos termos ou da privacidade muda. É ela que fica gravada no aceite. */
export const versaoTermos = cfg => sha256(bruto(cfg, 'politica_termos') + bruto(cfg, 'politica_privacidade')).slice(0, 12);

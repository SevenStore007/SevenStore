// Regras de preço do pedido. Funções puras, em centavos, sempre executadas no servidor.

export const subtotalDe = itens => itens.reduce((soma, i) => soma + i.preco_final * i.quantidade, 0);

/** Motivo pelo qual o cupom não vale agora, ou null se vale. */
export function problemaCupom(cupom, subtotal, agora = new Date()) {
  if (!cupom || !cupom.ativo) return 'Cupom não encontrado.';
  if (cupom.inicio && new Date(cupom.inicio) > agora) return 'Esse cupom ainda não começou a valer.';
  if (cupom.fim && new Date(cupom.fim) <= agora) return 'Esse cupom venceu.';
  if (cupom.limite_uso !== null && cupom.usos >= cupom.limite_uso) return 'Esse cupom atingiu o limite de usos.';
  if (subtotal < cupom.minimo) return `Esse cupom vale para compras a partir de R$ ${(cupom.minimo / 100).toFixed(2).replace('.', ',')}.`;
  return null;
}

export function descontoCupom(cupom, subtotal) {
  const valor = cupom.tipo === 'percentual' ? Math.round(subtotal * cupom.valor / 100) : cupom.valor;
  return Math.min(valor, subtotal);
}

export const precoPix = (valor, percentual) => valor - Math.round(valor * percentual / 100);

/** O desconto do Pix incide sobre os produtos já com cupom; nunca sobre o frete. */
export function calcularTotais({ itens, cupom = null, frete = 0, forma, pixPercentual = 0 }) {
  const subtotal = subtotalDe(itens);
  const desconto_cupom = cupom && !problemaCupom(cupom, subtotal) ? descontoCupom(cupom, subtotal) : 0;
  const produtos = subtotal - desconto_cupom;
  const desconto_pix = forma === 'pix' ? produtos - precoPix(produtos, pixPercentual) : 0;
  return { subtotal, desconto_cupom, desconto_pix, frete, total: produtos - desconto_pix + frete };
}

/** Quanto falta em produtos (já com o cupom) para o frete grátis da loja; null quando não há essa regra. */
export function faltaFreteGratis(valorProdutos, acimaDe) {
  return acimaDe > 0 ? Math.max(acimaDe - valorProdutos, 0) : null;
}

/** Pontos de uma compra: só conta cada faixa completa. */
export const pontosDaCompra = (valor, { cada, ganha }) => cada > 0 ? Math.floor(Math.max(valor, 0) / cada) * ganha : 0;

export function parcela(valor, vezes) {
  return Math.ceil(valor / Math.max(vezes, 1));
}

/** Pacote único: soma os pesos e empilha as alturas. */
export function pacote(itens) {
  return itens.reduce((p, i) => ({
    peso_g: p.peso_g + i.peso_g * i.quantidade,
    altura_cm: p.altura_cm + i.altura_cm * i.quantidade,
    largura_cm: Math.max(p.largura_cm, i.largura_cm),
    comprimento_cm: Math.max(p.comprimento_cm, i.comprimento_cm)
  }), { peso_g: 0, altura_cm: 0, largura_cm: 0, comprimento_cm: 0 });
}

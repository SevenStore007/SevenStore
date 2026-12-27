// O carrinho guarda na sessão só variação e quantidade. Preço e estoque são lidos do banco a cada visita.
import * as Cupom from '../models/Cupom.js';
import { cotar } from './frete.js';
import { montarItens } from './pedidos.js';
import { calcularTotais, descontoCupom, faltaFreteGratis, problemaCupom, subtotalDe } from './precos.js';

export const MAX_POR_ITEM = 20;
const MAX_ITENS = 40;

export const linhas = req => req.session.carrinho || [];

export function acrescentar(req, variacaoId, quantidade, estoque) {
  const carrinho = [...linhas(req)];
  const i = carrinho.findIndex(l => l.variacao_id === variacaoId);
  const atual = i < 0 ? 0 : carrinho[i].quantidade;
  const nova = Math.min(atual + quantidade, estoque, MAX_POR_ITEM);
  if (i >= 0) carrinho[i] = { variacao_id: variacaoId, quantidade: nova };
  else if (carrinho.length < MAX_ITENS) carrinho.push({ variacao_id: variacaoId, quantidade: nova });
  req.session.carrinho = carrinho;
  return nova - atual;
}

export function definir(req, variacaoId, quantidade) {
  req.session.carrinho = linhas(req)
    .map(l => l.variacao_id === variacaoId ? { ...l, quantidade: Math.min(quantidade, MAX_POR_ITEM) } : l)
    .filter(l => l.quantidade > 0);
}

export function esvaziar(req) {
  delete req.session.carrinho;
  delete req.session.cupom;
}

/** Itens, cupom, meios de envio e totais do carrinho desta sessão, sempre recalculados. */
export async function resumir(req, cfg, { cep = req.session.cep, freteId = req.session.freteId, forma } = {}) {
  const avisos = [];
  const guardadas = linhas(req);
  const itens = (await montarItens(guardadas)).flatMap(i => {
    if (i.estoque === 0) { avisos.push(`${i.nome} (${i.tamanho}, ${i.cor}) esgotou e saiu do carrinho.`); return []; }
    if (i.quantidade > i.estoque) { avisos.push(`A quantidade de ${i.nome} (${i.tamanho}, ${i.cor}) foi ajustada para o que temos em estoque.`); return [{ ...i, quantidade: i.estoque }]; }
    return [i];
  });
  if (itens.length < guardadas.length && !avisos.length) avisos.push('Um produto saiu do catálogo e foi removido do carrinho.');
  if (avisos.length) req.session.carrinho = itens.map(i => ({ variacao_id: i.variacao_id, quantidade: i.quantidade }));

  const subtotal = subtotalDe(itens);
  let cupom = null;
  if (req.session.cupom && itens.length) {
    cupom = await Cupom.porCodigo(req.session.cupom, { clienteId: req.session.clienteId });
    const problema = problemaCupom(cupom, subtotal);
    if (problema) { avisos.push(`Cupom ${req.session.cupom} retirado. ${problema}`); delete req.session.cupom; cupom = null; }
  }
  const desconto = cupom ? descontoCupom(cupom, subtotal) : 0;
  const { opcoes } = cep ? await cotar({ cep, itens, cfg, desconto }) : { opcoes: [] };
  const frete = opcoes.find(o => o.id === freteId) || opcoes[0] || null;
  const totais = f => calcularTotais({ itens, cupom, frete: frete?.valor || 0, forma: f, pixPercentual: cfg.pix_percentual });
  return { itens, avisos, cupom, cep: cep || '', opcoes, frete, faltaFrete: faltaFreteGratis(subtotal - desconto, cfg.frete_gratis_acima), totais: totais(forma), totalPix: totais('pix').total };
}

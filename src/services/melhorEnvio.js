// Conversa com a API do Melhor Envio: cotação, carrinho de etiquetas e rastreio.
import { env } from '../config/env.js';

export const ligado = () => Boolean(env.melhorEnvio.token);

/** Falha respondida pela API, já com um texto que a equipe entende. */
export class ErroMelhorEnvio extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}

const PADRAO = {
  401: 'O Melhor Envio recusou o token. Ele pode ter vencido: gere outro e troque MELHORENVIO_TOKEN na hospedagem.',
  403: 'O token do Melhor Envio não tem permissão para isto. Gere outro com as permissões de cotação, carrinho e rastreio.'
};

async function chamar(caminho, corpo, prazo) {
  const r = await fetch(`${env.melhorEnvio.url}/api/v2/me/${caminho}`, {
    method: 'POST',
    signal: AbortSignal.timeout(prazo),
    headers: {
      Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${env.melhorEnvio.token}`,
      'User-Agent': `Seven Store (${env.melhorEnvio.contato})`
    },
    body: JSON.stringify(corpo)
  });
  const dados = await r.json().catch(() => null);
  if (r.ok && dados) return dados;
  const detalhes = Object.values(dados?.errors || {}).flat().filter(t => typeof t === 'string').join(' ');
  throw new ErroMelhorEnvio(r.status, PADRAO[r.status] || `O Melhor Envio respondeu: ${String(detalhes || dados?.message || dados?.error || `erro ${r.status}`).slice(0, 250)}`);
}

/** Medidas no formato da API, respeitando o tamanho mínimo aceito pelos Correios. */
const volume = p => ({ weight: Math.max(p.peso_g / 1000, 0.1), height: Math.max(p.altura_cm, 2), width: Math.max(p.largura_cm, 11), length: Math.max(p.comprimento_cm, 16) });

/** Serviços que atendem o trajeto. Valores em centavos e prazos em dias úteis. */
export async function calcular({ origem, destino, pacote, valorProdutos }) {
  const servicos = await chamar('shipment/calculate', {
    from: { postal_code: origem }, to: { postal_code: destino }, package: volume(pacote),
    options: { insurance_value: valorProdutos / 100, receipt: false, own_hand: false }
  }, 6000);
  return servicos.filter(s => !s.error && Number(s.custom_price ?? s.price) > 0).map(s => {
    const d = s.custom_delivery_range || s.delivery_range || {};
    return { id: s.id, nome: `${s.company?.name || ''} ${s.name}`.trim(), valor: Math.round(Number(s.custom_price ?? s.price) * 100), min: d.min, max: d.max };
  });
}

/** Põe a etiqueta no carrinho da loja. Nada é pago aqui: a compra é concluída no site do Melhor Envio. */
export async function adicionarAoCarrinho({ servico, remetente, destinatario, itens, pacote, chaveNota, codigo, link }) {
  const valor = itens.reduce((s, i) => s + i.preco_unitario * i.quantidade, 0);
  const r = await chamar('cart', {
    service: servico, from: remetente, to: destinatario,
    products: itens.map(i => ({ name: i.nome, quantity: i.quantidade, unitary_value: i.preco_unitario / 100 })),
    volumes: [volume(pacote)],
    options: {
      insurance_value: valor / 100, receipt: false, own_hand: false, reverse: false,
      // Sem nota fiscal, o envio segue com declaração de conteúdo.
      non_commercial: !chaveNota, ...(chaveNota && { invoice: { key: chaveNota } }),
      platform: 'Seven Store', tags: [{ tag: codigo, url: link }]
    }
  }, 15_000);
  if (!r.id) throw new ErroMelhorEnvio(502, 'O Melhor Envio não devolveu o número da etiqueta. Confira o carrinho no site deles antes de tentar de novo.');
  return String(r.id);
}

/** Situação da etiqueta e código de rastreio, ou null se ela não existe mais. */
export async function rastrear(id) {
  const r = (await chamar('shipment/tracking', { orders: [id] }, 10_000))[id];
  return r ? { situacao: r.status, rastreio: r.tracking || null } : null;
}

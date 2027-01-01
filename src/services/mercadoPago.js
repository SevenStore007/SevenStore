// Pix: o QR Code aparece no próprio site. Cartão: a pessoa digita os dados na página do Mercado Pago (Checkout Pro),
// então número, validade e código de segurança nunca passam por este servidor.
import { createHmac } from 'node:crypto';
import { env } from '../config/env.js';
import { iguais } from '../utils/cripto.js';

const API = 'https://api.mercadopago.com';

async function chamar(metodo, caminho, corpo, idempotencia) {
  const r = await fetch(API + caminho, {
    method: metodo,
    signal: AbortSignal.timeout(12_000),
    headers: {
      Authorization: `Bearer ${env.mercadoPago.token}`, 'Content-Type': 'application/json',
      ...(idempotencia && { 'X-Idempotency-Key': idempotencia })
    },
    body: corpo && JSON.stringify(corpo)
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mercado Pago respondeu ${r.status} em ${metodo} ${caminho.replace(/\d{6,}/, ':id')}: ${String(dados.message || '').slice(0, 120)}`);
  return dados;
}

// A API espera a data com o fuso explícito.
const comFuso = d => new Date(new Date(d).getTime() - 3 * 3600e3).toISOString().replace('Z', '-03:00');
// O Mercado Pago recusa aviso para endereço sem https, como o localhost.
const avisos = () => env.url.startsWith('https://') ? { notification_url: `${env.url}/webhooks/mercadopago` } : {};

export async function criarPix(pedido) {
  const [first_name, ...resto] = pedido.nome.split(' ');
  const p = await chamar('POST', '/v1/payments', {
    transaction_amount: pedido.total / 100,
    description: `Pedido ${pedido.codigo} - Seven Store`,
    payment_method_id: 'pix',
    external_reference: pedido.codigo,
    date_of_expiration: comFuso(pedido.reservado_ate),
    payer: { email: pedido.email, first_name, last_name: resto.join(' ') || undefined },
    ...avisos()
  }, `pix-${pedido.codigo}`);
  return { provedorId: p.id, status: p.status, dados: { copia_cola: p.point_of_interaction?.transaction_data?.qr_code } };
}

/** Depois do vencimento, o banco leva até 3 dias úteis para avisar que o boleto foi pago. Com o fim de semana, são 5 corridos. */
export const FOLGA_BOLETO_DIAS = 5;
export const vencimentoBoleto = pedido => new Date(new Date(pedido.reservado_ate).getTime() - FOLGA_BOLETO_DIAS * 864e5);
const TIPO = { credito: 'credit_card', debito: 'debit_card', boleto: 'ticket' };

export async function criarCheckout(pedido, { parcelas }) {
  const tipo = TIPO[pedido.forma_pagamento];
  const vence = comFuso(tipo === 'ticket' ? vencimentoBoleto(pedido) : pedido.reservado_ate);
  const volta = `${env.url}/pedido/${pedido.codigo}?t=${pedido.token_acesso}`;
  const p = await chamar('POST', '/checkout/preferences', {
    items: [{ id: pedido.codigo, title: `Pedido ${pedido.codigo} - Seven Store`, quantity: 1, currency_id: 'BRL', unit_price: pedido.total / 100 }],
    payer: { name: pedido.nome, email: pedido.email },
    external_reference: pedido.codigo,
    payment_methods: {
      excluded_payment_types: ['ticket', 'atm', 'bank_transfer', 'credit_card', 'debit_card'].filter(id => id !== tipo).map(id => ({ id })),
      installments: tipo === 'credit_card' ? parcelas : 1
    },
    back_urls: { success: volta, pending: volta, failure: volta },
    ...(env.url.startsWith('https://') && { auto_return: 'approved' }),
    expires: true,
    expiration_date_to: vence,
    ...(tipo === 'ticket' && { date_of_expiration: vence }),
    statement_descriptor: 'SEVENSTORE',
    ...avisos()
  }, `pref-${pedido.codigo}`);
  return { provedorId: p.id, status: 'pending', dados: { url: p.init_point } };
}

export async function consultar(id) {
  const p = await chamar('GET', `/v1/payments/${encodeURIComponent(id)}`);
  return {
    id: String(p.id), status: p.status, referencia: p.external_reference, moeda: p.currency_id,
    valor: Math.round(p.transaction_amount * 100), tipo: p.payment_type_id === 'bank_transfer' ? 'pix' : p.payment_type_id
  };
}

/** Tipos de pagamento que a conta pode receber. Serve para conferir se a chave funciona. */
export const meiosAtivos = async () => new Set((await chamar('GET', '/v1/payment_methods')).filter(m => m.status === 'active').map(m => m.payment_type_id));

export const reembolsar = (id, valor, chave) => chamar('POST', `/v1/payments/${encodeURIComponent(id)}/refunds`, { amount: valor / 100 }, chave);
/** Fecha a página de pagamento, para um pedido cancelado não ser pago depois por um link guardado. */
export const encerrarCheckout = id => chamar('PUT', `/checkout/preferences/${encodeURIComponent(id)}`, { expires: true, expiration_date_to: comFuso(Date.now()) });
export const cancelar = id => chamar('PUT', `/v1/payments/${encodeURIComponent(id)}`, { status: 'cancelled' });

/** Confere a assinatura do aviso (cabeçalho x-signature) e recusa avisos com mais de 10 minutos. */
export function assinaturaValida({ assinatura, requestId, dataId }, segredo = env.mercadoPago.segredoWebhook, agora = Date.now()) {
  if (!segredo || !assinatura || !dataId) return false;
  const partes = Object.fromEntries(String(assinatura).split(',').map(p => p.trim().split('=', 2)));
  if (!/^\d{10,13}$/.test(partes.ts || '') || !partes.v1) return false;
  const ts = Number(partes.ts) * (partes.ts.length === 10 ? 1000 : 1);
  if (Math.abs(agora - ts) > 10 * 60_000) return false;
  const texto = `id:${String(dataId).toLowerCase()};${requestId ? `request-id:${requestId};` : ''}ts:${partes.ts};`;
  return iguais(createHmac('sha256', segredo).update(texto).digest('hex'), partes.v1);
}

import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import * as Pagamento from '../models/Pagamento.js';
import * as Pedido from '../models/Pedido.js';
import { ErroNegocio } from '../utils/erros.js';
import { log } from '../utils/log.js';
import * as mercadoPago from './mercadoPago.js';
import * as pedidos from './pedidos.js';

/** 'mercadopago', 'simulado' (só fora de produção) ou null, quando não há pagamento on-line configurado. */
export const provedor = () => env.mercadoPago.token ? 'mercadopago' : env.producao ? null : 'simulado';

/** Cria a cobrança do pedido, ou devolve a que já existe. */
export async function iniciar(pedido, cfg) {
  const nome = provedor(), tipo = { pix: 'pix', boleto: 'boleto' }[pedido.forma_pagamento] || 'cartao';
  if (!nome) throw new ErroNegocio('O pagamento on-line ainda não está disponível.');
  const existente = (await Pagamento.doPedido(pedido.id)).find(p => p.tipo === tipo && p.dados && p.status === 'pending');
  if (existente) return existente;
  const c = nome === 'simulado'
    ? { provedorId: `sim-${randomUUID()}`, status: 'pending', dados: tipo === 'pix' ? { copia_cola: `PAGAMENTO SIMULADO ${pedido.codigo}` } : { url: null } }
    : tipo === 'pix' ? await mercadoPago.criarPix(pedido) : await mercadoPago.criarCheckout(pedido, cfg);
  await Pagamento.gravar({ pedidoId: pedido.id, provedor: nome, provedorId: c.provedorId, tipo, status: c.status, valor: pedido.total, dados: c.dados });
  return Pagamento.porProvedor(nome, String(c.provedorId));
}

/** Aplica o estado de um pagamento ao pedido. Pode receber o mesmo aviso várias vezes sem efeito repetido. */
export async function aplicar({ id, status, referencia, moeda, valor, tipo }, nome) {
  const pedido = referencia && await Pedido.porCodigo(referencia);
  if (!pedido) return false;
  await Pagamento.gravar({ pedidoId: pedido.id, provedor: nome, provedorId: id, tipo, status, valor });
  if (status === 'approved') {
    if (moeda !== 'BRL' || valor < pedido.total) {
      log.error({ pedido: pedido.codigo }, 'Pagamento aprovado com valor diferente do pedido');
      await Pedido.atualizar(pedido.id, { alerta: 'O valor pago é diferente do total do pedido. Confira antes de separar.' });
      return false;
    }
    await pedidos.confirmarPagamento(pedido.id);
    if ((await Pagamento.doPedido(pedido.id)).filter(p => p.status === 'approved').length > 1) {
      await Pedido.atualizar(pedido.id, { alerta: 'Este pedido recebeu mais de um pagamento. Confira e devolva o excedente no Mercado Pago.' });
    }
  }
  if (['charged_back', 'in_mediation'].includes(status)) {
    await Pedido.atualizar(pedido.id, { alerta: 'O comprador contestou o pagamento no Mercado Pago. Confira no painel deles.' });
  }
  return true;
}

/** O aviso só diz que algo mudou. O estado verdadeiro é sempre buscado na API do provedor. */
export async function processarAviso(idPagamento) {
  return aplicar(await mercadoPago.consultar(idPagamento), 'mercadopago');
}

export async function simular(pedido, aprovado) {
  if (provedor() !== 'simulado') throw new ErroNegocio('Pagamento simulado desligado.', { status: 404 });
  const p = (await Pagamento.doPedido(pedido.id)).find(x => x.provedor === 'simulado');
  if (!p) throw new ErroNegocio('Esse pedido não tem cobrança.');
  return aplicar({ id: p.provedor_id, status: aprovado ? 'approved' : 'rejected', referencia: pedido.codigo, moeda: 'BRL', valor: pedido.total, tipo: p.tipo }, 'simulado');
}

const aprovado = lista => lista.find(p => p.status === 'approved' && p.valor > p.reembolsado);

/** Quanto ainda pode ser devolvido pelo provedor. */
export async function reembolsavel(pedidoId) {
  const p = aprovado(await Pagamento.doPedido(pedidoId));
  return p ? p.valor - p.reembolsado : 0;
}

/** Devolve true se o dinheiro saiu pelo provedor e false se a loja precisa devolver por fora (venda manual). */
export async function reembolsar(pedidoId, valor, chave) {
  const p = aprovado(await Pagamento.doPedido(pedidoId));
  if (!p) return false;
  if (valor > p.valor - p.reembolsado) throw new ErroNegocio('O reembolso é maior do que o valor que ainda pode ser devolvido.');
  if (p.provedor === 'mercadopago') {
    try {
      await mercadoPago.reembolsar(p.provedor_id, valor, chave);
    } catch (erro) {
      log.error({ erro: erro.message }, 'Reembolso recusado');
      throw new ErroNegocio('O Mercado Pago não aceitou o reembolso. Confira o saldo e tente de novo.', { status: 502 });
    }
  }
  await Pagamento.somarReembolso(p.id, valor);
  const pedido = await Pedido.porId(pedidoId);
  if (pedido.alerta === Pagamento.FALTA_REEMBOLSO && await Pagamento.devolvidoAoCliente(pedidoId) >= pedido.total) await Pedido.atualizar(pedidoId, { alerta: null });
  return true;
}

/** Fecha tudo o que ainda poderia ser pago quando o pedido é cancelado: Pix, boleto e a página de pagamento. */
export async function cancelarAbertos(pedidoId) {
  for (const p of await Pagamento.doPedido(pedidoId)) {
    if (p.provedor !== 'mercadopago' || p.status !== 'pending') continue;
    const fechar = { pix: mercadoPago.cancelar, ticket: mercadoPago.cancelar, cartao: mercadoPago.encerrarCheckout, boleto: mercadoPago.encerrarCheckout }[p.tipo];
    await fechar?.(p.provedor_id).catch(erro => log.warn({ erro: erro.message }, 'Não foi possível cancelar a cobrança'));
  }
}

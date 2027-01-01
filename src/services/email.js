import { mkdir, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import * as Configuracao from '../models/Configuracao.js';
import { brl, data } from '../utils/formatos.js';
import { log } from '../utils/log.js';
import { pontosDaCompra } from './precos.js';

export const configurado = Boolean(env.smtp.host);
const transporte = configurado && nodemailer.createTransport({
  host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465, requireTLS: env.smtp.port !== 465,
  auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  // Um serviço de e-mail travado não pode prender o site.
  connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000
});

const escapar = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const registrarFalha = erro => log.error({ erro: erro.message }, 'Falha ao enviar e-mail');

/** Usado nos testes para ler o que seria enviado. */
export const enviados = [];

async function enviar(para, assunto, paragrafos, botao = null, sair = null) {
  if (!para) return;
  const texto = [...paragrafos, botao && `${botao.texto}: ${botao.url}`, 'Seven Store', sair && `Para não receber mais: ${sair}`].filter(Boolean).join('\n\n');
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f3f3;font-family:Arial,sans-serif;color:#0b0b0b">
<div style="max-width:560px;margin:0 auto;padding:24px"><div style="background:#0b0b0b;color:#fff;padding:20px 24px;border-radius:12px 12px 0 0;font-size:22px;font-weight:bold">Seven Store</div>
<div style="background:#fff;padding:24px;border-radius:0 0 12px 12px;font-size:15px;line-height:1.6"><h1 style="font-size:20px;margin:0 0 16px">${escapar(assunto)}</h1>
${paragrafos.map(p => `<p>${escapar(p).replace(/\n/g, '<br>')}</p>`).join('')}
${botao ? `<p><a href="${escapar(botao.url)}" style="display:inline-block;background:#0b0b0b;color:#fff;padding:12px 22px;border-radius:99px;text-decoration:none;font-weight:bold">${escapar(botao.texto)}</a></p>` : ''}</div>
${sair ? `<p style="font-size:12px;color:#5c5c5c;text-align:center">Você recebeu porque autorizou as novidades da Seven Store. <a href="${escapar(sair)}" style="color:#5c5c5c">Não quero mais receber</a></p>` : ''}</div></body></html>`;
  // Quem responde a um aviso do site fala com a caixa de entrada da loja, e não com o remetente automático.
  const replyTo = (await Configuracao.carregar().catch(() => ({}))).email || undefined;
  if (env.teste) return void enviados.push({ para, assunto, texto, replyTo });
  if (transporte) return void await transporte.sendMail({ from: env.remetente, replyTo, to: para, subject: assunto, text: texto, html, ...(sair && { headers: { 'List-Unsubscribe': `<${sair}>` } }) });
  if (env.producao) return log.error('SMTP não configurado: e-mail não enviado');
  const pasta = path.join(env.storage, 'emails');
  await mkdir(pasta, { recursive: true });
  const arquivo = path.join(pasta, `${Date.now()}-${randomBytes(3).toString('hex')}-${assunto.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`);
  await writeFile(arquivo, html);
  log.info({ arquivo }, 'E-mail gravado em arquivo (sem SMTP)');
}

export const teste = para => enviar(para, 'Teste de e-mail da Seven Store', ['Se você recebeu esta mensagem, o envio de e-mails da loja está funcionando.']);

const linkPedido = p => ({ texto: 'Ver pedido', url: `${env.url}/pedido/${p.codigo}?t=${p.token_acesso}` });

export const pedidoCriado = p => enviar(p.email, `Recebemos o pedido ${p.codigo}`, [
  `Olá, ${p.nome.split(' ')[0]}. Seu pedido foi registrado e as peças estão reservadas até o fim do prazo de pagamento.`, `Total: ${brl(p.total)}`], linkPedido(p));
export function pagamentoConfirmado(p) {
  const pontos = p.cliente_id && p.pontos_cada ? pontosDaCompra(p.total - p.frete, { cada: p.pontos_cada, ganha: p.pontos_ganha }) : 0;
  return enviar(p.email, `Pagamento confirmado: pedido ${p.codigo}`, ['Recebemos o pagamento. Agora vamos separar as suas peças.', pontos && `Você ganhou ${pontos} ${pontos === 1 ? 'ponto' : 'pontos'} nesta compra.`].filter(Boolean), linkPedido(p));
}
export const trocaDePontos = r => enviar(r.email, `Troca de pontos: ${r.nome}`, r.cupom
  ? [`Seu cupom é ${r.cupom}. Use no carrinho, com a sua conta aberta.`, `Ele vale uma vez, até ${data(r.cupom_fim)}.`]
  : [`O código do seu brinde é ${r.codigo}.`, 'Mostre o código na loja ou fale com a gente para combinar a entrega.'], { texto: 'Ver meus pontos', url: `${env.url}/pontos` });
export const pagoSemEstoque = p => enviar(p.email, `Recebemos o pagamento do pedido ${p.codigo}`, [
  'O pagamento chegou depois do prazo da reserva e uma das peças já tinha sido vendida.', 'A loja vai falar com você para combinar a troca da peça ou a devolução do dinheiro.'], linkPedido(p));
export const pedidoEnviado = p => enviar(p.email, `Seu pedido ${p.codigo} foi enviado`, [p.rastreio ? `Código de rastreio: ${p.rastreio}` : 'Suas peças estão a caminho.'], linkPedido(p));
export const pedidoEmSeparacao = p => enviar(p.email, `Estamos separando o pedido ${p.codigo}`, ['As suas peças estão sendo separadas e embaladas. Avisamos assim que elas saírem.'], linkPedido(p));
export const pedidoEntregue = p => enviar(p.email, `Pedido ${p.codigo} entregue`, ['O pedido foi marcado como entregue. Se você não recebeu, fale com a loja.', 'Precisa trocar ou devolver? O pedido é feito na página da compra.'], linkPedido(p));
export const pedidoCancelado = p => enviar(p.email, `Pedido ${p.codigo} cancelado`, [p.anterior === 'aguardando_pagamento'
  ? 'O pagamento não foi confirmado no prazo ou o pedido foi cancelado. Se ainda quiser as peças, é só refazer a compra.'
  : 'Seu pedido foi cancelado. Se você já pagou, a loja vai tratar do reembolso.'], linkPedido(p));

export function devolucaoAtualizada(p, { tipo, destino, resposta, reembolso }) {
  const troca = tipo === 'troca', nome = troca ? 'troca' : 'devolução';
  const [resultado, explicacao] = {
    aprovada: ['aprovada', 'Agora envie ou leve a peça para a loja. Se tiver dúvida de como fazer, responda pelo WhatsApp da loja.'],
    recusada: ['não aprovada', 'Se quiser entender melhor, fale com a loja.'],
    concluida: ['concluída', troca ? 'Recebemos a sua peça e separamos a nova.' : 'Recebemos a sua peça.']
  }[destino];
  return enviar(p.email, `Sua ${nome} foi ${resultado}: pedido ${p.codigo}`, [
    explicacao, reembolso > 0 && `Valor devolvido: ${brl(reembolso)}. O prazo para aparecer depende do meio de pagamento.`, resposta && `Mensagem da loja: ${resposta}`
  ].filter(Boolean), linkPedido(p));
}

export const produtoVoltou = (para, { nome, peca, link }) => enviar(para, `Chegou: ${peca}`, [
  `Olá, ${nome.split(' ')[0]}. A peça que você pediu para acompanhar está disponível de novo: ${peca}.`, 'As unidades são limitadas ao estoque da loja, e o aviso não reserva a peça.'], { texto: 'Ver o produto', url: link });

export const novidade = (para, { assunto, texto, cupom, link, cancelar }) => enviar(para, assunto, [...texto.split(/\n{2,}/), cupom && `Use o cupom ${cupom} no carrinho.`].filter(Boolean), link && { texto: 'Ver no site', url: link }, cancelar);

export const recuperarSenha = (para, token, area) => enviar(para, 'Redefinir sua senha', [
  'Recebemos um pedido para trocar a sua senha. O link vale por 30 minutos e só pode ser usado uma vez.', 'Se não foi você, ignore este e-mail: a senha continua a mesma.'],
{ texto: 'Criar nova senha', url: `${env.url}${area === 'admin' ? '/admin' : '/conta'}/redefinir?token=${token}` });
export const confirmarEmail = (para, token) => enviar(para, 'Confirme o seu e-mail', [
  'Confirme que este e-mail é seu para liberar todos os recursos da sua conta. O link vale por 24 horas e só funciona com a sua conta aberta.',
  'Se você não criou uma conta na Seven Store, ignore esta mensagem.'], { texto: 'Confirmar e-mail', url: `${env.url}/conta/confirmar-email?token=${token}` });
export const convite = (para, nome, token) => enviar(para, 'Seu acesso ao painel da Seven Store', [
  `Olá, ${nome.split(' ')[0]}. Crie a sua senha para entrar no painel. O link vale por 48 horas.`, 'No primeiro acesso você vai configurar a verificação em duas etapas no celular.'],
{ texto: 'Criar senha', url: `${env.url}/admin/redefinir?token=${token}` });

import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Cliente from '../../models/Cliente.js';
import * as Devolucao from '../../models/Devolucao.js';
import * as Pagamento from '../../models/Pagamento.js';
import * as Pontos from '../../models/Pontos.js';
import * as Pedido from '../../models/Pedido.js';
import * as Carrinho from '../../services/carrinho.js';
import { comEnderecoDoCep } from '../../services/frete.js';
import { vencimentoBoleto } from '../../services/mercadoPago.js';
import * as pagamentos from '../../services/pagamentos.js';
import { pontosDaCompra } from '../../services/precos.js';
import * as pedidos from '../../services/pedidos.js';
import { iguais } from '../../utils/cripto.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { digitos } from '../../utils/formatos.js';
import { log } from '../../utils/log.js';
import { cep, email, inteiro, linhaUnica, telefone, texto, textoLongo, textoOpcional, uf, validar, z } from '../../utils/validacao.js';

const FORMAS = ['pix', 'credito', 'debito', 'boleto'];
/** O boleto só vale quando a loja liga em Configurações. */
const aceita = (cfg, forma) => FORMAS.includes(forma) && (forma !== 'boleto' || cfg.boleto_ativo);
const Comprador = z.object({ nome: texto(120, 3), email, telefone });
export const Endereco = z.object({ cep, rua: texto(160), numero: texto(20), complemento: textoOpcional(80), bairro: texto(100), cidade: texto(100), uf });
const Compra = Comprador.extend(Endereco.shape).extend({
  forma: z.enum(FORMAS, 'Escolha a forma de pagamento.'), frete: z.string('Escolha o envio.').min(1).max(40), chave: z.uuid(), total: inteiro(1, 999999999)
});

async function mostrar(req, res, dados, { erros = {}, mensagem = null, status = 200 } = {}) {
  const { cfg } = res.locals;
  const cepValido = cep.safeParse(dados.cep);
  const forma = aceita(cfg, dados.forma) ? dados.forma : 'pix';
  const resumo = await Carrinho.resumir(req, cfg, { cep: cepValido.success ? cepValido.data : null, freteId: dados.frete, forma });
  if (!resumo.itens.length) return res.redirect('/carrinho');
  // Uma chave por tentativa de compra: enviar o mesmo formulário duas vezes gera um pedido só.
  req.session.chaveEnvio ||= randomUUID();
  const enderecos = req.session.clienteId ? await Cliente.enderecos(req.session.clienteId) : [];
  res.set('Cache-Control', 'no-store');
  res.status(status).render('loja/checkout', {
    titulo: 'Finalizar compra', semIndexar: true, ...resumo, dados: { ...dados, forma, frete: resumo.frete?.id }, erros, mensagem, enderecos,
    chave: req.session.chaveEnvio, temPagamento: Boolean(pagamentos.provedor())
  });
}

export async function ver(req, res) {
  let dados = { cep: req.session.cep, frete: req.session.freteId };
  if (req.session.clienteId) {
    const cliente = await Cliente.porId(req.session.clienteId);
    const enderecos = await Cliente.enderecos(req.session.clienteId);
    const escolhido = enderecos.find(e => e.id === Number(req.query.endereco)) || enderecos.find(e => e.cep === req.session.cep) || (req.session.cep ? null : enderecos[0]);
    dados = { ...dados, ...(cliente && { nome: cliente.nome, email: cliente.email, telefone: cliente.telefone }), ...escolhido };
  }
  return mostrar(req, res, dados);
}

export async function enviar(req, res) {
  const { cfg } = res.locals, dados = { ...req.body };
  if (digitos(dados.cep).length === 8) req.session.cep = digitos(dados.cep);
  if (dados.acao !== 'confirmar') return mostrar(req, res, dados);
  try {
    if (!pagamentos.provedor()) throw new ErroNegocio('O pagamento on-line ainda não está disponível. Finalize pelo WhatsApp.');
    const d = validar(Compra, dados);
    if (!aceita(cfg, d.forma)) throw new ErroNegocio('Escolha outra forma de pagamento.');
    if (d.chave !== req.session.chaveEnvio) throw new ErroNegocio('Esta página ficou desatualizada. Confira os dados e confirme de novo.', { status: 409 });
    const { opcoes, avisos } = await Carrinho.resumir(req, cfg, { cep: d.cep, freteId: d.frete, forma: d.forma });
    if (avisos.length) throw new ErroNegocio(avisos.join(' '), { status: 409 });
    const frete = opcoes.find(o => o.id === d.frete);
    if (!frete) throw new ErroNegocio('Escolha um meio de envio para o seu CEP.', { campos: { frete: 'Escolha o envio.' } });
    const { nome, telefone: tel, ...resto } = await comEnderecoDoCep(d);
    const pedido = await pedidos.criarDoSite({
      linhas: Carrinho.linhas(req), comprador: { nome, email: d.email, telefone: tel }, endereco: Endereco.parse(resto), forma: d.forma,
      cupomCodigo: req.session.cupom, frete, clienteId: req.session.clienteId || null, chaveEnvio: d.chave, totalVisto: d.total, cfg
    });
    Carrinho.esvaziar(req);
    delete req.session.chaveEnvio;
    req.session.pedidos = [...(req.session.pedidos || []), pedido.codigo].slice(-20);
    // Se o provedor falhar agora, o pedido continua reservado e a página dele permite tentar de novo.
    await pagamentos.iniciar(pedido, cfg).catch(erro => log.error({ erro: erro.message }, 'Falha ao criar a cobrança'));
    res.redirect(303, `/pedido/${pedido.codigo}`);
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    return mostrar(req, res, dados, { erros: erro.campos, mensagem: erro.message, status: erro.status });
  }
}

/** Só abre o pedido para quem o fez: pela conta, pela sessão da compra ou pelo link do e-mail. */
export async function carregarPedido(req, res, next) {
  const codigo = String(req.params.codigo).toUpperCase();
  const pedido = /^[A-Z2-9]{8}$/.test(codigo) ? await Pedido.porCodigo(codigo) : null;
  const dono = pedido && (
    (pedido.cliente_id && pedido.cliente_id === req.session.clienteId) || req.session.pedidos?.includes(pedido.codigo) || (req.query.t && iguais(req.query.t, pedido.token_acesso)));
  if (!dono) throw naoEncontrado('Pedido não encontrado. Abra pelo link do e-mail ou entre na sua conta.');
  res.set('Cache-Control', 'no-store');
  req.pedido = pedido;
  next?.();
}

export async function pedido(req, res) {
  await carregarPedido(req, res);
  const p = req.pedido;
  if (req.query.t) {
    // Tira o token do endereço, para ele não vazar no histórico ou em um link copiado.
    req.session.pedidos = [...new Set([...(req.session.pedidos || []), p.codigo])].slice(-20);
    return res.redirect(`/pedido/${p.codigo}`);
  }
  const [itens, historico, cobrancas, devolucoes, usadas] = await Promise.all([
    Pedido.itens(p.id), Pedido.historico(p.id), Pagamento.doPedido(p.id), Devolucao.doPedido(p.id), Devolucao.comprometidas(p.id)
  ]);
  const cobranca = p.status === 'aguardando_pagamento' ? cobrancas.find(c => c.dados && c.status === 'pending') : null;
  const pix = cobranca?.dados.copia_cola;
  res.render('loja/pedido', { erros: {}, dados: {},
    titulo: `Pedido ${p.codigo}`, semIndexar: true, p, itens, historico, devolucoes, cobranca,
    boletoVence: p.forma_pagamento === 'boleto' && p.reservado_ate ? vencimentoBoleto(p) : null,
    recusado: p.status === 'aguardando_pagamento' && cobrancas.some(c => c.status === 'rejected'),
    qr: pix ? await QRCode.toDataURL(pix, { margin: 1, width: 280 }) : null,
    // Quem comprou sem conta vê a compra e o pagamento. As etapas da entrega são da conta do cliente.
    acompanha: Boolean(p.cliente_id) || p.origem !== 'site',
    pontos: !p.pontos_cada ? 0 : p.status === 'aguardando_pagamento' ? pontosDaCompra(p.total - p.frete, { cada: p.pontos_cada, ganha: p.pontos_ganha }) : await Pontos.lancadosNoPedido(p.id),
    simulado: cobranca?.provedor === 'simulado', temPagamento: Boolean(pagamentos.provedor()),
    devolviveis: ['enviado', 'entregue'].includes(p.status) ? itens.map(i => ({ ...i, livre: i.quantidade - Number(usadas.find(u => u.id === i.id)?.n || 0) })).filter(i => i.livre > 0) : []
  });
}

export const status = (req, res) => res.json({ status: req.pedido.status });

export async function pagar(req, res) {
  if (req.pedido.status !== 'aguardando_pagamento') throw new ErroNegocio('Esse pedido não está mais aguardando pagamento.', { status: 409 });
  try {
    await pagamentos.iniciar(req.pedido, res.locals.cfg);
  } catch (erro) {
    log.error({ erro: erro.message }, 'Falha ao criar a cobrança');
    avisarNaProxima(req, 'Não conseguimos gerar o pagamento agora. Tente de novo em instantes.', 'erro');
  }
  res.redirect(`/pedido/${req.pedido.codigo}`);
}

export async function cancelar(req, res) {
  await pedidos.cancelarPeloCliente(req.pedido.id);
  avisarNaProxima(req, 'Pedido cancelado. Nada será cobrado.');
  res.redirect(`/pedido/${req.pedido.codigo}`);
}

/** Guarda na conta um pedido feito sem entrar. Só quem já tem acesso ao pedido chega aqui, e um pedido com dono não muda. */
export async function vincular(req, res) {
  if (!req.session.clienteId) return res.redirect(`/conta/entrar?voltar=/pedido/${req.pedido.codigo}`);
  if (await Pedido.vincular(req.pedido.id, req.session.clienteId)) avisarNaProxima(req, 'Pedido guardado na sua conta. Os avisos da entrega chegam por aqui e por e-mail.');
  res.redirect(`/pedido/${req.pedido.codigo}`);
}

export async function simular(req, res) {
  await pagamentos.simular(req.pedido, req.body.resultado === 'aprovar');
  res.redirect(`/pedido/${req.pedido.codigo}`);
}

export async function solicitarDevolucao(req, res) {
  const d = validar(z.object({ tipo: z.enum(['troca', 'devolucao'], 'Escolha troca ou devolução.'), motivo: textoLongo(500, 5) }), req.body);
  const itens = Object.entries(req.body).filter(([k]) => /^item_\d{1,10}$/.test(k)).map(([k, v]) => ({ itemId: Number(k.slice(5)), quantidade: Number(linhaUnica(v)) || 0 }))
    .filter(i => Number.isInteger(i.quantidade) && i.quantidade > 0 && i.quantidade <= 100);
  await pedidos.solicitarDevolucao(req.pedido.id, { ...d, itens });
  avisarNaProxima(req, 'Solicitação enviada. A loja vai responder por aqui.');
  res.redirect(`/pedido/${req.pedido.codigo}`);
}

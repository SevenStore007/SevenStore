import { transacao } from '../../config/db.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Configuracao from '../../models/Configuracao.js';
import * as Devolucao from '../../models/Devolucao.js';
import * as Pagamento from '../../models/Pagamento.js';
import * as Pedido from '../../models/Pedido.js';
import * as Produto from '../../models/Produto.js';
import * as Cliente from '../../models/Cliente.js';
import { auditar } from '../../services/auditoria.js';
import * as etiquetas from '../../services/etiquetas.js';
import * as pagamentos from '../../services/pagamentos.js';
import { Endereco } from '../loja/checkout.js';
import { acertar } from '../../services/pontos.js';
import * as pedidos from '../../services/pedidos.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { brl, FORMAS_PAGAMENTO, ORIGENS, STATUS_PEDIDO } from '../../utils/formatos.js';
import { chaveNotaOpcional, cpf, dinheiroOpcional, dinheiro, email, id, inteiro, linhaUnica, marcado, telefoneOpcional, texto, textoLongo, textoOpcional, validar, z } from '../../utils/validacao.js';
import { intervalo } from './painel.js';

const conhecido = (mapa, v) => Object.hasOwn(mapa, v || '') ? v : '';

export async function lista(req, res) {
  const f = { busca: linhaUnica(req.query.busca).slice(0, 80), status: conhecido(STATUS_PEDIDO, req.query.status), origem: conhecido(ORIGENS, req.query.origem), pagina: Math.max(parseInt(req.query.pagina, 10) || 1, 1) };
  res.render('admin/pedidos/lista', { titulo: 'Pedidos', ...await Pedido.listar({ ...f, ...intervalo(req.query) }), ...f, query: req.query });
}

async function daRota(req) {
  const p = await Pedido.porId(validar(z.object({ id }), { id: req.params.id }).id);
  if (!p) throw naoEncontrado('Pedido não encontrado.');
  return p;
}

export async function ver(req, res) {
  const p = await daRota(req);
  const [itens, historico, cobrancas, devolucoes, usadas, reembolsavel] = await Promise.all([
    Pedido.itens(p.id), Pedido.historico(p.id), Pagamento.doPedido(p.id), Devolucao.doPedido(p.id), Devolucao.comprometidas(p.id), pagamentos.reembolsavel(p.id)
  ]);
  const variacoes = Object.fromEntries(await Promise.all([...new Set(itens.map(i => i.produto_id))].map(async x => [x, await Produto.variacoes(x)])));
  res.render('admin/pedidos/ver', {
    titulo: `Pedido ${p.codigo}`, p, itens, historico, cobrancas, devolucoes, variacoes, reembolsavel, proximos: Pedido.TRANSICOES[p.status],
    etiqueta: { podeLevar: etiquetas.podeLevar(p), falta: etiquetas.faltaNoRemetente(await Configuracao.carregar()) },
    devolviveis: ['enviado', 'entregue'].includes(p.status) ? itens.map(i => ({ ...i, livre: i.quantidade - Number(usadas.find(u => u.id === i.id)?.n || 0) })).filter(i => i.livre > 0) : []
  });
}

export async function mudarStatus(req, res) {
  const p = await daRota(req);
  const d = validar(z.object({ status: z.enum(Object.keys(STATUS_PEDIDO)), rastreio: textoOpcional(80), nota: textoOpcional(300), repor: marcado }), req.body);
  await pedidos.mudarStatus(p.id, d.status, { autor: req.eu.nome, funcionarioId: req.eu.id, nota: d.nota, rastreio: d.rastreio || undefined, repor: d.repor });
  await auditar(req, 'mudou o status', 'pedido', p.id, { status: p.status, rastreio: p.rastreio }, { status: d.status, rastreio: d.rastreio || p.rastreio });
  avisarNaProxima(req, `Pedido ${p.codigo}: ${STATUS_PEDIDO[d.status].toLowerCase()}.`);
  res.redirect(`/admin/pedidos/${p.id}`);
}
export async function salvarRastreio(req, res) {
  const p = await daRota(req);
  const { rastreio } = validar(z.object({ rastreio: texto(80, 5) }), req.body);
  await Pedido.atualizar(p.id, { rastreio });
  await auditar(req, 'informou rastreio', 'pedido', p.id, { rastreio: p.rastreio }, { rastreio });
  avisarNaProxima(req, 'Rastreio salvo.');
  res.redirect(`/admin/pedidos/${p.id}`);
}
export async function criarEtiqueta(req, res) {
  const p = await daRota(req);
  const d = validar(z.object({ cpf, chave_nota: chaveNotaOpcional }), req.body);
  const etiqueta = await etiquetas.levarAoCarrinho(p.id, { cpf: d.cpf, chaveNota: d.chave_nota }, await Configuracao.carregar());
  await auditar(req, 'levou ao carrinho do Melhor Envio', 'pedido', p.id, null, { etiqueta });
  avisarNaProxima(req, 'Etiqueta no carrinho do Melhor Envio. Pague e imprima por lá.');
  res.redirect(`/admin/pedidos/${p.id}#etiqueta`);
}
export async function atualizarEtiqueta(req, res) {
  const p = await daRota(req);
  const r = await etiquetas.atualizar(p);
  if (r.rastreio) await auditar(req, 'buscou o rastreio', 'pedido', p.id, { rastreio: p.rastreio }, { rastreio: r.rastreio });
  avisarNaProxima(req, r.texto);
  res.redirect(`/admin/pedidos/${p.id}#etiqueta`);
}
export async function resolverAlerta(req, res) {
  const p = await daRota(req);
  await Pedido.atualizar(p.id, { alerta: null });
  await auditar(req, 'resolveu o alerta', 'pedido', p.id, { alerta: p.alerta }, { alerta: null });
  res.redirect(`/admin/pedidos/${p.id}`);
}

export async function anonimizar(req, res) {
  const p = await daRota(req);
  if (!await Pedido.anonimizar(p.id)) throw new ErroNegocio('Só é possível em pedidos encerrados e feitos sem conta. Para quem tem conta, use a tela Clientes.', { status: 409 });
  await auditar(req, 'removeu os dados pessoais', 'pedido', p.id);
  avisarNaProxima(req, 'Dados pessoais removidos deste pedido.');
  res.redirect(`/admin/pedidos/${p.id}`);
}

export async function reembolsar(req, res) {
  const p = await daRota(req);
  const d = validar(z.object({ valor: dinheiro(1), disponivel: inteiro(1, 999999999) }), req.body);
  await transacao(async () => {
    await Pedido.travarPorId(p.id);
    // Se outra pessoa reembolsou enquanto a tela estava aberta, o valor disponível mudou.
    if (await pagamentos.reembolsavel(p.id) !== d.disponivel) throw new ErroNegocio('Esse pagamento já teve um reembolso. Confira o valor e tente de novo.', { status: 409 });
    await pagamentos.reembolsar(p.id, d.valor, `reembolso-${p.id}-${d.disponivel}`);
    await acertar(await Pedido.porId(p.id));
    await Pedido.registrar(p.id, p.status, req.eu.nome, `Reembolso de ${brl(d.valor)}`);
  });
  await auditar(req, 'reembolsou', 'pedido', p.id, null, { valor: d.valor });
  avisarNaProxima(req, `Reembolso de ${brl(d.valor)} feito.`);
  res.redirect(`/admin/pedidos/${p.id}`);
}

const itensDevolucao = corpo => Object.entries(corpo).filter(([k]) => /^item_\d{1,10}$/.test(k)).map(([k, v]) => ({ itemId: Number(k.slice(5)), quantidade: /^\d{1,3}$/.test(v) ? Number(v) : 0 }));
export async function abrirDevolucao(req, res) {
  const p = await daRota(req);
  const d = validar(z.object({ tipo: z.enum(['troca', 'devolucao']), motivo: textoLongo(500, 3) }), req.body);
  const novo = await pedidos.solicitarDevolucao(p.id, { ...d, itens: itensDevolucao(req.body) }, req.eu.id);
  await auditar(req, `abriu ${d.tipo === 'troca' ? 'troca' : 'devolução'}`, 'pedido', p.id, null, { solicitacao: novo });
  avisarNaProxima(req, 'Solicitação aberta. Conclua quando a peça chegar.');
  res.redirect(`/admin/pedidos/${p.id}#devolucoes`);
}
export async function resolverDevolucao(req, res) {
  const d = validar(z.object({ id, acao: z.enum(['aprovar', 'recusar', 'concluir']), resposta: textoOpcional(500), repor: marcado, reembolso: dinheiroOpcional }), { ...req.body, id: req.params.id });
  if (d.reembolso && !res.locals.pode('pedidos.reembolsar')) throw new ErroNegocio('Seu perfil não pode reembolsar. Peça a quem tem permissão.', { status: 403 });
  const trocas = Object.fromEntries(Object.entries(req.body).filter(([k, v]) => /^troca_\d{1,10}$/.test(k) && /^\d{1,10}$/.test(v)).map(([k, v]) => [Number(k.slice(6)), Number(v)]));
  const r = await pedidos.resolverDevolucao(d.id, { acao: d.acao, resposta: d.resposta, reporEstoque: d.repor, reembolso: d.reembolso || 0, trocas, funcionario: req.eu });
  await auditar(req, `${d.acao === 'aprovar' ? 'aprovou' : d.acao === 'recusar' ? 'recusou' : 'concluiu'} ${r.devolucao.tipo === 'troca' ? 'troca' : 'devolução'}`, 'pedido', r.devolucao.pedido_id, null, { solicitacao: d.id, reembolso: d.reembolso || 0, repor: d.repor });
  avisarNaProxima(req, `Solicitação ${Devolucao.STATUS[r.destino].toLowerCase()}.${r.porFora ? ` Esse pedido não foi pago pelo site: devolva ${brl(d.reembolso)} ao cliente por fora.` : ''}`);
  res.redirect(`/admin/pedidos/${r.devolucao.pedido_id}#devolucoes`);
}
export const devolucoes = async (req, res) => res.render('admin/pedidos/devolucoes', { titulo: 'Trocas e devoluções', lista: await Devolucao.abertas(), STATUS: Devolucao.STATUS });

export const telaNovo = (req, res, extras = {}) => res.render('admin/pedidos/novo', { titulo: 'Registrar venda', dados: { origem: 'loja', status: 'entregue', forma: 'pix' }, erros: {}, mensagem: null, linhas: [], ...extras });
export async function criar(req, res) {
  const ids = [req.body.variacao ?? []].flat(), qtds = [req.body.quantidade ?? []].flat();
  const linhas = ids.map((v, i) => ({ variacao_id: Number(v), quantidade: Number(qtds[i]) }));
  try {
    const d = validar(z.object({
      origem: z.enum(['whatsapp', 'loja'], 'Escolha a origem.'), forma: z.enum(Object.keys(FORMAS_PAGAMENTO), 'Escolha o pagamento.'), status: z.enum(['aguardando_pagamento', 'pago', 'entregue'], 'Escolha a situação.'),
      nome: texto(120, 2), telefone: telefoneOpcional, email: z.preprocess(v => linhaUnica(v) || null, z.union([z.null(), email], 'Informe um e-mail válido.')), desconto: dinheiroOpcional, frete: dinheiroOpcional, observacao: textoOpcional(500)
    }), req.body);
    // Endereço: ou vem completo, ou não vem.
    const comEndereco = ['cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'].some(c => linhaUnica(req.body[c]));
    const endereco = comEndereco ? validar(Endereco, req.body) : {};
    const itens = validar(z.array(z.object({ variacao_id: inteiro(1, 4294967295), quantidade: inteiro(1, 999) })).max(60), linhas);
    const unicas = [...itens.reduce((m, i) => m.set(i.variacao_id, { ...i, quantidade: (m.get(i.variacao_id)?.quantidade || 0) + i.quantidade }), new Map()).values()];
    if (d.desconto && !res.locals.pode('pedidos.desconto')) throw new ErroNegocio('Seu perfil não pode dar desconto.', { status: 403, campos: { desconto: 'Sem permissão.' } });
    const cliente = d.email ? await Cliente.porEmailConfirmado(d.email) : null;
    const p = await pedidos.criarManual({
      linhas: unicas, comprador: { ...endereco, nome: d.nome, telefone: d.telefone, email: d.email, cliente_id: cliente?.id }, origem: d.origem, forma: d.forma, status: d.status, desconto: d.desconto || 0, frete: d.frete || 0, observacao: d.observacao, funcionario: req.eu
    });
    await auditar(req, 'registrou venda', 'pedido', p.id, null, { total: p.total, origem: p.origem, desconto: p.desconto_manual });
    avisarNaProxima(req, `Venda ${p.codigo} registrada: ${brl(p.total)}.`);
    res.redirect(`/admin/pedidos/${p.id}`);
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    const detalhes = await pedidos.montarItens(linhas.filter(l => Number.isInteger(l.variacao_id) && l.quantidade > 0));
    telaNovo(req, res.status(erro.status), { dados: req.body, erros: erro.campos, mensagem: erro.message, linhas: detalhes });
  }
}
export async function buscarVariacoes(req, res) {
  const termo = linhaUnica(req.query.q).slice(0, 60);
  res.json(termo.length < 2 ? [] : (await Produto.buscarVariacoes(termo)).map(v => ({ id: v.id, texto: `${v.nome}, ${v.tamanho}, ${v.cor}`, estoque: v.estoque, preco: Number(v.preco_final) })));
}

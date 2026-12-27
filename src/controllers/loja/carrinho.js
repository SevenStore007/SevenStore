import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Cupom from '../../models/Cupom.js';
import * as Produto from '../../models/Produto.js';
import { relerSessao } from '../../config/sessao.js';
import * as Carrinho from '../../services/carrinho.js';
import { cotar, enderecoDoCep } from '../../services/frete.js';
import { problemaCupom, subtotalDe } from '../../services/precos.js';
import { ErroNegocio } from '../../utils/erros.js';
import { cep as esquemaCep, id, inteiro, linhaUnica, validar, z } from '../../utils/validacao.js';

export async function ver(req, res) {
  const resumo = await Carrinho.resumir(req, res.locals.cfg);
  res.locals.qtdCarrinho = resumo.itens.reduce((s, i) => s + i.quantidade, 0);
  res.set('Cache-Control', 'no-store');
  res.render('loja/carrinho', { titulo: 'Carrinho', semIndexar: true, ...resumo, max: Carrinho.MAX_POR_ITEM });
}

const Escolha = z.object({ produto_id: id, tamanho_id: id, cor_id: id, quantidade: inteiro(1, Carrinho.MAX_POR_ITEM) });

export async function adicionar(req, res) {
  const d = validar(Escolha, req.body);
  const v = (await Produto.variacoes(d.produto_id)).find(x => x.tamanho_id === d.tamanho_id && x.cor_id === d.cor_id);
  const [item] = v ? await Produto.itensPorVariacao([v.id]) : [];
  if (!item) throw new ErroNegocio('Escolha um tamanho e uma cor disponíveis.');
  if (!item.estoque) throw new ErroNegocio('Essa combinação de tamanho e cor esgotou.', { status: 409 });
  const entrou = Carrinho.acrescentar(req, v.id, d.quantidade, item.estoque);
  const texto = entrou === d.quantidade ? 'Adicionado ao carrinho.' : 'Você já tem no carrinho o máximo disponível dessa peça.';

  if (req.accepts(['html', 'json']) === 'json') {
    return res.json({ ok: true, texto, total: Carrinho.linhas(req).reduce((s, i) => s + i.quantidade, 0) });
  }
  avisarNaProxima(req, texto);
  res.redirect(req.body.acao === 'comprar' ? '/carrinho' : `/produto/${item.slug}`);
}

export function alterar(req, res) {
  const d = validar(z.object({ variacao_id: id, quantidade: inteiro(0, Carrinho.MAX_POR_ITEM) }), req.body);
  Carrinho.definir(req, d.variacao_id, d.quantidade);
  res.redirect('/carrinho');
}

export function remover(req, res) {
  Carrinho.definir(req, validar(z.object({ variacao_id: id }), req.body).variacao_id, 0);
  res.redirect('/carrinho');
}

export async function cupom(req, res) {
  const codigo = linhaUnica(req.body.codigo).toUpperCase().slice(0, 30);
  if (!codigo) {
    delete req.session.cupom;
    return res.redirect('/carrinho');
  }
  const { itens } = await Carrinho.resumir(req, res.locals.cfg);
  const problema = problemaCupom(await Cupom.porCodigo(codigo, { clienteId: req.session.clienteId }), subtotalDe(itens));
  if (problema) avisarNaProxima(req, codigo.startsWith('PONTOS-') && !req.session.clienteId ? 'Entre na sua conta para usar o cupom trocado por pontos.' : problema, 'erro');
  else { req.session.cupom = codigo; avisarNaProxima(req, `Cupom ${codigo} aplicado.`); }
  res.redirect('/carrinho');
}

export function frete(req, res) {
  if (req.body.cep !== undefined) {
    const r = esquemaCep.safeParse(req.body.cep);
    if (r.success) req.session.cep = r.data;
    else avisarNaProxima(req, 'O CEP tem 8 números.', 'erro');
  }
  if (typeof req.body.frete === 'string') req.session.freteId = req.body.frete.slice(0, 40);
  res.redirect('/carrinho');
}

export async function cotarProduto(req, res) {
  const d = validar(z.object({ produto_id: id, cep: esquemaCep, quantidade: inteiro(1, Carrinho.MAX_POR_ITEM) }), req.body);
  const [v] = await Produto.variacoes(d.produto_id);
  const [item] = v ? await Produto.itensPorVariacao([v.id]) : [];
  if (!item) throw new ErroNegocio('Produto indisponível.');
  const { opcoes, uf } = await cotar({ cep: d.cep, itens: [{ ...item, quantidade: d.quantidade }], cfg: res.locals.cfg });
  await relerSessao(req);
  req.session.cep = d.cep;
  res.render('parciais/opcoes-frete', { opcoes, uf });
}

export async function endereco(req, res) {
  const r = esquemaCep.safeParse(req.params.cep);
  const dados = r.success ? await enderecoDoCep(r.data) : null;
  res.status(dados ? 200 : 404).json(dados || { erro: 'CEP não encontrado' });
}

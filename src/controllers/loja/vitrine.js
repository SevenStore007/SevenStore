import { env } from '../../config/env.js';
import * as Avaliacao from '../../models/Avaliacao.js';
import * as Catalogo from '../../models/Catalogo.js';
import * as AvisoEstoque from '../../models/AvisoEstoque.js';
import * as Cliente from '../../models/Cliente.js';
import * as Conteudo from '../../models/Conteudo.js';
import * as Produto from '../../models/Produto.js';
import { avisarNaProxima, comPagina } from '../../middlewares/locais.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { url as urlImagem } from '../../services/imagens.js';
import { centavos, email, idOpcional, linhaUnica, telefoneOpcional, texto, validar, z } from '../../utils/validacao.js';

export async function inicio(req, res) {
  const [banners, categorias, lancamentos, vendidos, destaques, avaliacoes] = await Promise.all([
    Conteudo.bannersAtivos(), Produto.categoriasComFoto(), Produto.vitrine('lancamentos'), Produto.vitrine('mais-vendidos'), Produto.destaques(), Avaliacao.recentes(3)
  ]);
  res.render('loja/inicio', { titulo: null, descricao: 'Streetwear e hip hop: camisas, moletons, calças, bermudas, tênis e acessórios da Seven Store.', banners, categorias, lancamentos, vendidos, destaques, avaliacoes });
}

const SLUG = /^[a-z0-9.-]{1,201}$/;
/** Lê os filtros do endereço, descartando o que não tem o formato esperado. */
function lerFiltros(query) {
  const lista = nome => [query[nome] || []].flat().filter(v => SLUG.test(v)).slice(0, 30);
  const preco = nome => { const v = centavos(query[nome]); return v > 0 ? v : null; };
  return {
    categoria: lista('categoria'), cor: lista('cor'), tamanho: lista('tamanho'), marca: lista('marca'), min: preco('min'), max: preco('max'),
    ordem: Object.hasOwn(Produto.ORDENACOES, query.ordem) ? query.ordem : null
  };
}

async function listagem(req, res, base, { titulo, descricao, ordemPadrao = 'vendidos', trilha = [], ...extras }) {
  const filtros = lerFiltros(req.query);
  const ordem = filtros.ordem || ordemPadrao;
  const consulta = { ...base, ...filtros };
  const pagina = Math.min(Math.max(parseInt(req.query.pagina, 10) || 1, 1), 500);
  const [resultado, facetas] = await Promise.all([Produto.listar(consulta, { ordem, pagina }), Produto.facetas(consulta)]);
  // Página que não existe mais (produto saiu do ar, link antigo): vai para a última.
  if (resultado.total && pagina > resultado.paginas) return res.redirect(comPagina(req.query, resultado.paginas));
  const marcados = ['categoria', 'cor', 'tamanho', 'marca'].reduce((n, k) => n + filtros[k].length, 0) + (filtros.min ? 1 : 0) + (filtros.max ? 1 : 0);
  res.render('loja/listagem', {
    titulo, descricao: descricao || `${titulo} na Seven Store.`, trilha, ...resultado, facetas, filtros, marcados, ordem, pagina,
    ordenacoes: Produto.ORDENACOES, query: req.query, ...extras
  });
}

export const colecao = (nome, titulo, ordemPadrao) => (req, res) => listagem(req, res, { colecao: nome }, { titulo, ordemPadrao });

export async function categoria(req, res) {
  const cat = await Catalogo.categoriaPorSlug(req.params.categoria);
  if (!cat) throw naoEncontrado('Essa categoria não existe.');
  const sub = req.params.sub ? await Catalogo.subcategoriaPorSlug(cat.id, req.params.sub) : null;
  if (req.params.sub && !sub) throw naoEncontrado('Essa categoria não existe.');
  const base = `/categoria/${cat.slug}`, itens = await Produto.atalhosDaCategoria(cat);
  return listagem(req, res, { categoriaId: cat.id, subcategoriaId: sub?.id }, {
    atalhos: itens.length ? [{ nome: 'Ver tudo', url: base }, ...itens] : [], atual: sub ? `${base}/${sub.slug}` : cat.usa_marcas && typeof req.query.marca === 'string' ? `${base}?marca=${req.query.marca}` : base,
    titulo: sub ? `${cat.nome}: ${sub.nome}` : cat.nome,
    trilha: sub ? [{ nome: cat.nome, url: `/categoria/${cat.slug}` }, { nome: sub.nome }] : [{ nome: cat.nome }]
  });
}

export async function busca(req, res) {
  const termo = linhaUnica(req.query.q).slice(0, 80);
  if (!termo) return res.redirect('/produtos');
  res.locals.busca = termo;
  return listagem(req, res, { busca: termo }, { titulo: `Busca: ${termo}`, trilha: [{ nome: 'Busca' }], semIndexar: true });
}

export async function produto(req, res) {
  const p = await Produto.porSlug(req.params.slug);
  if (!p) throw naoEncontrado('Esse produto não está mais disponível.');
  const [imagens, variacoes, similares, avaliacoes] = await Promise.all([
    Produto.imagens(p.id), Produto.variacoes(p.id), Produto.similares(p), Avaliacao.doProduto(p.id)
  ]);
  const unicos = (chave, montar) => [...new Map(variacoes.map(v => [v[chave], montar(v)])).values()];
  res.render('loja/produto', {
    titulo: p.nome, descricao: p.descricao.replace(/\s+/g, ' ').slice(0, 155), p, imagens, similares, avaliacoes,
    trilha: [{ nome: p.categoria, url: `/categoria/${p.categoria_slug}` }, ...(p.subcategoria ? [{ nome: p.subcategoria, url: `/categoria/${p.categoria_slug}/${p.subcategoria_slug}` }] : []), { nome: p.nome }],
    tamanhos: unicos('tamanho_id', v => ({ id: v.tamanho_id, nome: v.tamanho })),
    cores: unicos('cor_id', v => ({ id: v.cor_id, nome: v.cor, hex: v.hex })),
    // A quantidade exata só vai para a página se o admin ligou essa opção.
    variacoes: variacoes.map(v => ({ id: v.id, t: v.tamanho_id, c: v.cor_id, tem: !p.fora_de_estoque && v.estoque > 0, ...(p.mostrar_estoque && { n: v.estoque }) })),
    cep: req.session.cep || '', contato: (req.session.clienteId && await Cliente.porId(req.session.clienteId)) || {},
    dadosEstruturados: {
      '@context': 'https://schema.org', '@type': 'Product', name: p.nome, description: p.descricao.slice(0, 5000), sku: String(p.id),
      url: `${env.url}/produto/${p.slug}`, image: imagens.map(i => env.url + urlImagem(i.arquivo, 1000)), ...(p.marca && { brand: { '@type': 'Brand', name: p.marca } }),
      offers: {
        '@type': 'Offer', url: `${env.url}/produto/${p.slug}`, priceCurrency: 'BRL', price: (p.preco_final / 100).toFixed(2),
        availability: `https://schema.org/${Number(p.estoque_total) > 0 ? 'InStock' : 'OutOfStock'}`
      }
    }
  });
}

const Aviso = z.object({
  nome: texto(120, 2), email: z.preprocess(v => linhaUnica(v) || null, z.union([z.null(), email], 'Informe um e-mail válido.')), whatsapp: telefoneOpcional, variacao_id: idOpcional
});
/** "Me avise quando houver reposição." */
export async function avisarQuandoChegar(req, res) {
  const p = await Produto.porSlug(req.params.slug);
  if (!p) throw naoEncontrado('Esse produto não está mais disponível.');
  try {
    if (!req.body.site) {
      const d = validar(Aviso, req.body);
      if (!d.email && !d.whatsapp) throw new ErroNegocio('Informe o e-mail ou o WhatsApp para receber o aviso.');
      const variacao = d.variacao_id && (await Produto.variacoes(p.id)).find(v => v.id === d.variacao_id);
      if (!p.fora_de_estoque && (variacao ? variacao.estoque > 0 : Number(p.estoque_total) > 0)) throw new ErroNegocio('Boa notícia: essa peça já está disponível.');
      await AvisoEstoque.pedir({ produtoId: p.id, variacaoId: variacao?.id || null, nome: d.nome, email: d.email, whatsapp: d.whatsapp });
    }
    avisarNaProxima(req, 'Combinado! Você recebe um aviso assim que a peça chegar.');
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    avisarNaProxima(req, Object.values(erro.campos)[0] || erro.message, 'erro');
  }
  res.redirect(303, `/produto/${p.slug}`);
}

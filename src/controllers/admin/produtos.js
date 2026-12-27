import { transacao } from '../../config/db.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Catalogo from '../../models/Catalogo.js';
import * as Estoque from '../../models/Estoque.js';
import * as Produto from '../../models/Produto.js';
import { auditar } from '../../services/auditoria.js';
import * as imagens from '../../services/imagens.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { reais } from '../../utils/formatos.js';
import { dinheiro, dinheiroOpcional, id, idOpcional, inteiro, linhaUnica, marcado, texto, textoLongo, textoLongoOpcional, validar, z } from '../../utils/validacao.js';

const Dados = z.object({
  nome: texto(140, 3), descricao: textoLongo(8000), tabela_medidas: textoLongoOpcional(3000),
  categoria_id: id, subcategoria_id: idOpcional, marca_id: idOpcional,
  preco: dinheiro(1), preco_promocional: dinheiroOpcional, custo: dinheiroOpcional,
  peso_g: inteiro(1, 50000), altura_cm: inteiro(1, 200), largura_cm: inteiro(1, 200), comprimento_cm: inteiro(1, 200),
  mostrar_estoque: marcado, lancamento: marcado, destaque: marcado, promocao: marcado, ativo: marcado, fora_de_estoque: marcado
});

async function daRota(req) {
  const p = await Produto.porId(validar(z.object({ id }), { id: req.params.id }).id);
  if (!p) throw naoEncontrado('Produto não encontrado.');
  return p;
}

export async function lista(req, res) {
  const filtros = { busca: linhaUnica(req.query.busca).slice(0, 80), categoria: Number(req.query.categoria) || null, situacao: String(req.query.situacao || ''), pagina: Math.max(parseInt(req.query.pagina, 10) || 1, 1) };
  res.render('admin/produtos/lista', { titulo: 'Produtos', ...await Produto.listarAdmin(filtros), ...filtros, query: req.query, categorias: (await Catalogo.categorias()).filter(c => !c.pai_id) });
}

async function formulario(res, atual, { dados, erros = {}, mensagem = null } = {}) {
  const [categorias, marcas, cores, tamanhos, fotos, variacoes] = await Promise.all([
    Catalogo.categorias(), Catalogo.marcas(), Catalogo.cores(), Catalogo.tamanhos(), atual ? Produto.imagens(atual.id) : [], atual ? Produto.variacoes(atual.id, false) : []
  ]);
  const padrao = { ativo: 0, peso_g: 300, altura_cm: 5, largura_cm: 25, comprimento_cm: 30 };
  const valores = dados || (atual ? { ...atual, preco: reais(atual.preco), preco_promocional: reais(atual.preco_promocional), custo: reais(atual.custo) } : padrao);
  res.render('admin/produtos/form', { titulo: atual ? atual.nome : 'Novo produto', atual, dados: valores, erros, mensagem, categorias, marcas, cores, tamanhos, fotos, variacoes });
}

export const novo = (req, res) => formulario(res, null);
export const editar = async (req, res) => formulario(res, await daRota(req));

export async function salvar(req, res) {
  const atual = req.params.id ? await daRota(req) : null;
  try {
    const d = validar(Dados, req.body);
    const categorias = await Catalogo.categorias();
    if (!categorias.some(c => c.id === d.categoria_id && !c.pai_id)) throw new ErroNegocio('Escolha a categoria.', { campos: { categoria_id: 'Escolha a categoria.' } });
    if (d.subcategoria_id && !categorias.some(c => c.id === d.subcategoria_id && c.pai_id === d.categoria_id)) throw new ErroNegocio('A subcategoria não pertence à categoria escolhida.', { campos: { subcategoria_id: 'Não pertence à categoria.' } });
    if (d.promocao && !d.preco_promocional) throw new ErroNegocio('Informe o preço promocional para ligar a promoção.', { campos: { preco_promocional: 'Informe o valor.' } });
    if (d.preco_promocional && d.preco_promocional >= d.preco) throw new ErroNegocio('O preço promocional precisa ser menor que o preço.', { campos: { preco_promocional: 'Precisa ser menor que o preço.' } });
    if (!res.locals.pode('custos.ver')) delete d.custo;
    if (!atual) d.ativo = false; // Sem foto e sem tamanho, ainda não vai para o site.
    const produtoId = atual ? atual.id : await Produto.criar(d);
    if (atual) await Produto.atualizar(produtoId, d);
    await auditar(req, atual ? 'editou' : 'criou', 'produto', produtoId, atual, d);
    avisarNaProxima(req, atual ? 'Produto salvo.' : 'Produto criado e ainda oculto. Agora envie as fotos, cadastre tamanhos e cores e marque “Visível no site”.');
    res.redirect(`/admin/produtos/${produtoId}`);
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    res.status(erro.status);
    return formulario(res, atual, { dados: req.body, erros: erro.campos, mensagem: erro.message });
  }
}

export async function duplicar(req, res) {
  const p = await daRota(req);
  const novoId = await Produto.duplicar(p.id);
  await auditar(req, 'duplicou', 'produto', novoId, null, { original: p.id });
  avisarNaProxima(req, 'Cópia criada, oculta e com estoque zerado.');
  res.redirect(`/admin/produtos/${novoId}`);
}
export async function visibilidade(req, res) {
  const p = await daRota(req);
  await Produto.definirAtivo(p.id, !p.ativo);
  await auditar(req, p.ativo ? 'ocultou' : 'publicou', 'produto', p.id);
  avisarNaProxima(req, p.ativo ? 'Produto oculto.' : 'Produto visível no site.');
  res.redirect('/admin/produtos');
}
export async function disponibilidade(req, res) {
  const p = await daRota(req);
  await Produto.definirForaDeEstoque(p.id, !p.fora_de_estoque);
  await auditar(req, p.fora_de_estoque ? 'voltou a vender' : 'marcou como fora de estoque', 'produto', p.id);
  avisarNaProxima(req, p.fora_de_estoque ? 'Produto à venda de novo. Quem pediu aviso será informado se houver peças no estoque.' : 'Produto fora de estoque. Ele continua no site, por último nas listas e sem o botão de comprar.');
  res.redirect('/admin/produtos');
}
export async function excluir(req, res) {
  const p = await daRota(req);
  await Produto.excluir(p.id);
  await auditar(req, 'excluiu', 'produto', p.id, { nome: p.nome, preco: p.preco });
  avisarNaProxima(req, `“${p.nome}” foi excluído. Pedidos antigos continuam mostrando o produto.`);
  res.redirect('/admin/produtos');
}

export async function enviarImagens(req, res) {
  const p = await daRota(req);
  const existentes = (await Produto.imagens(p.id)).length, enviados = (req.files || []).filter(f => f.fieldname === 'imagens' && f.size);
  if (!enviados.length) throw new ErroNegocio('Escolha pelo menos uma imagem.');
  if (existentes + enviados.length > Produto.MAX_IMAGENS) throw new ErroNegocio(`Cada produto tem até ${Produto.MAX_IMAGENS} fotos. Este já tem ${existentes}.`);
  for (const f of enviados) await Produto.adicionarImagem(p.id, await imagens.salvar(f.buffer, 'produto'), null);
  await auditar(req, 'enviou fotos', 'produto', p.id, null, { quantidade: enviados.length });
  avisarNaProxima(req, enviados.length === 1 ? 'Foto enviada.' : `${enviados.length} fotos enviadas.`);
  res.redirect(`/admin/produtos/${p.id}#fotos`);
}
export async function moverImagem(req, res) {
  const p = await daRota(req);
  const { imagem_id } = validar(z.object({ imagem_id: id }), req.body);
  const ids = (await Produto.imagens(p.id)).map(i => i.id), de = ids.indexOf(imagem_id);
  if (de < 0) throw naoEncontrado('Foto não encontrada.');
  const para = { principal: 0, antes: Math.max(de - 1, 0), depois: Math.min(de + 1, ids.length - 1) }[req.body.para] ?? de;
  ids.splice(para, 0, ids.splice(de, 1)[0]);
  await Produto.ordenarImagens(p.id, ids);
  res.redirect(`/admin/produtos/${p.id}#fotos`);
}
export async function corImagem(req, res) {
  const p = await daRota(req);
  const d = validar(z.object({ imagem_id: id, cor_id: idOpcional }), req.body);
  if (d.cor_id && !(await Produto.variacoes(p.id, false)).some(v => v.cor_id === d.cor_id)) throw new ErroNegocio('Esse produto não tem essa cor.');
  await Produto.definirCorImagem(p.id, d.imagem_id, d.cor_id);
  avisarNaProxima(req, 'Cor da foto salva.');
  res.redirect(`/admin/produtos/${p.id}#fotos`);
}
export async function removerImagem(req, res) {
  const p = await daRota(req);
  const arquivo = await Produto.removerImagem(p.id, validar(z.object({ imagem_id: id }), req.body).imagem_id);
  if (arquivo) await imagens.remover(arquivo);
  await auditar(req, 'removeu foto', 'produto', p.id);
  avisarNaProxima(req, 'Foto removida.');
  res.redirect(`/admin/produtos/${p.id}#fotos`);
}

const ids = v => [v ?? []].flat();
/** Cria todas as combinações dos tamanhos e cores marcados. */
export async function criarVariacoes(req, res) {
  const p = await daRota(req);
  const d = validar(z.object({ tamanhos: z.preprocess(ids, z.array(id).min(1, 'Marque pelo menos um tamanho.').max(40)), cores: z.preprocess(ids, z.array(id).min(1, 'Marque pelo menos uma cor.').max(20)), estoque_minimo: inteiro(0, 9999), estoque: inteiro(0, 99999) }), req.body);
  const lancar = d.estoque > 0 && res.locals.pode('estoque.movimentar');
  await transacao(async () => {
    const antes = new Set((await Produto.variacoes(p.id, false)).map(v => v.id));
    for (const tamanho_id of d.tamanhos) for (const cor_id of d.cores) {
      const v = await Produto.criarVariacao(p.id, { tamanho_id, cor_id, estoque_minimo: d.estoque_minimo });
      if (lancar && !antes.has(v)) await Estoque.movimentar({ variacaoId: v, tipo: 'entrada', quantidade: d.estoque, motivo: 'Estoque inicial', funcionarioId: req.eu.id });
    }
  }).catch(erro => { throw erro.code === 'ER_NO_REFERENCED_ROW_2' ? new ErroNegocio('Tamanho ou cor inexistente.') : erro; });
  await auditar(req, 'criou tamanhos e cores', 'produto', p.id, null, d);
  avisarNaProxima(req, 'Tamanhos e cores salvos.');
  res.redirect(`/admin/produtos/${p.id}#variacoes`);
}
export async function salvarVariacao(req, res) {
  const p = await daRota(req);
  const d = validar(z.object({ variacao_id: id, estoque_minimo: inteiro(0, 9999), ativo: marcado }), req.body);
  const v = await Produto.variacaoPorId(d.variacao_id);
  if (v?.produto_id !== p.id) throw naoEncontrado('Variação não encontrada.');
  await Produto.atualizarVariacao(v.id, d);
  await auditar(req, 'editou variação', 'produto', p.id, { ativo: Boolean(v.ativo), estoque_minimo: v.estoque_minimo }, { ativo: d.ativo, estoque_minimo: d.estoque_minimo });
  avisarNaProxima(req, 'Variação salva.');
  res.redirect(`/admin/produtos/${p.id}#variacoes`);
}

// Lista de todos os endereços públicos do site, para usar em banners, mensagens e redes sociais.
import * as Catalogo from '../models/Catalogo.js';
import * as Configuracao from '../models/Configuracao.js';
import * as Produto from '../models/Produto.js';

const FIXOS = [
  ['Páginas principais', [['Início', '/'], ['Todos os produtos', '/produtos'], ['Lançamentos', '/lancamentos'], ['Mais vendidos', '/mais-vendidos'], ['Promoções', '/promocoes'], ['Pontos', '/pontos'], ['Avaliações', '/avaliacoes'], ['Contato', '/contato']]],
  ['Conta e compra', [['Carrinho', '/carrinho'], ['Finalizar compra', '/checkout'], ['Entrar', '/conta/entrar'], ['Criar conta', '/conta/cadastro'], ['Recuperar senha', '/conta/esqueci'], ['Meus pedidos', '/conta'], ['Avisos dos pedidos', '/conta/avisos'], ['Endereços', '/conta/enderecos'], ['Meus dados', '/conta/dados'], ['Avaliar compras', '/conta/avaliar']]],
  ['Políticas', [['Termos de uso', '/politicas/termos'], ['Privacidade', '/politicas/privacidade'], ['Frete', '/politicas/frete'], ['Trocas e devoluções', '/politicas/trocas-e-devolucoes']]]
];
const grupo = (titulo, links) => ({ titulo, links: links.map(([nome, url]) => ({ nome, url })) });

export async function enderecosDoSite() {
  const [menu, produtos, cfg] = await Promise.all([Catalogo.menu(), Produto.paraSitemap(), Configuracao.carregar()]);
  return [
    ...FIXOS.map(([titulo, links]) => grupo(titulo, links.filter(([, url]) => url !== '/pontos' || cfg.pontos_ativo))),
    grupo('Categorias e marcas', menu.flatMap(c => [[c.nome, c.url], ...c.itens.map(i => [`${c.nome}: ${i.nome}`, i.url])])),
    grupo('Produtos à venda', produtos.map(p => [p.nome, `/produto/${p.slug}`])),
    grupo('Painel da equipe', [['Entrar no painel', '/admin']])
  ].filter(g => g.links.length);
}
/** Sugestões do campo "Ao clicar, abre" dos banners. */
export const sugestoes = async () => (await enderecosDoSite()).filter(g => !['Conta e compra', 'Painel da equipe'].includes(g.titulo)).flatMap(g => g.links);

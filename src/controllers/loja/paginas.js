import { env } from '../../config/env.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Avaliacao from '../../models/Avaliacao.js';
import * as Catalogo from '../../models/Catalogo.js';
import * as Configuracao from '../../models/Configuracao.js';
import * as Conteudo from '../../models/Conteudo.js';
import * as Produto from '../../models/Produto.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { textoLegal } from '../../services/textosLegais.js';
import { blocosTexto } from '../../utils/formatos.js';
import { email, linhaUnica, marcado, telefoneOpcional, texto, textoLongo, validar, z } from '../../utils/validacao.js';

export async function avaliacoes(req, res) {
  const pagina = Math.max(parseInt(req.query.pagina, 10) || 1, 1);
  res.render('loja/avaliacoes', { titulo: 'Avaliações', descricao: 'O que dizem os clientes que compraram na Seven Store.', ...await Avaliacao.publicas(pagina), pagina });
}

export const ASSUNTOS = ['Dúvida sobre produto', 'Pedido em andamento', 'Troca ou devolução', 'Parceria', 'Meus dados (LGPD)', 'Outro assunto'];
const telaContato = (res, extras) => res.render('loja/contato', { titulo: 'Contato', descricao: 'Fale com a Seven Store.', assuntos: ASSUNTOS, dados: {}, erros: {}, mensagem: null, ...extras });
export const contato = (req, res) => telaContato(res);
export async function enviarContato(req, res) {
  // Campo invisível: só robôs preenchem. Eles recebem a mesma resposta de sucesso.
  if (!req.body.site) {
    try {
      await Conteudo.criarMensagem(validar(z.object({
        nome: texto(120, 2), email, telefone: telefoneOpcional, assunto: z.enum(ASSUNTOS, 'Escolha o assunto.'), mensagem: textoLongo(2000, 10)
      }), req.body));
    } catch (erro) {
      if (!(erro instanceof ErroNegocio)) throw erro;
      return telaContato(res.status(erro.status), { dados: req.body, erros: erro.campos, mensagem: erro.message });
    }
  }
  avisarNaProxima(req, 'Mensagem enviada. A resposta vai para o seu e-mail.');
  res.redirect('/contato');
}

const POLITICAS = {
  termos: ['Termos de uso', 'politica_termos'],
  privacidade: ['Política de privacidade', 'politica_privacidade'], frete: ['Política de frete', 'politica_frete'], 'trocas-e-devolucoes': ['Trocas e devoluções', 'politica_trocas']
};
export function politica(req, res) {
  if (!Object.hasOwn(POLITICAS, req.params.nome)) throw naoEncontrado();
  const [titulo, chave] = POLITICAS[req.params.nome];
  res.render('loja/politica', { titulo, descricao: `${titulo} da Seven Store.`, nome: req.params.nome, blocos: blocosTexto(textoLegal(res.locals.cfg, chave, env.url.replace(/^https?:\/\//, ''))) });
}

export async function inscrever(req, res) {
  const responder = (status, mensagem, tipo) => {
    if (req.accepts(['html', 'json']) === 'json') return res.status(status).json({ texto: mensagem, tipo });
    avisarNaProxima(req, mensagem, tipo);
    res.redirect('/');
  };
  try {
    if (!req.body.site) {
      await Conteudo.inscrever(validar(z.object({
        nome: texto(120, 2), whatsapp: telefoneOpcional, email, consentimento: marcado.refine(Boolean, 'Marque a autorização para receber as novidades.')
      }), req.body));
    }
    responder(200, 'Pronto! Você vai receber as novidades da Seven Store.', 'ok');
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    responder(422, Object.values(erro.campos)[0] || erro.message, 'erro');
  }
}
// O link do e-mail só mostra o botão. Assim, um antivírus que abre links não descadastra ninguém.
export const confirmarCancelamento = (req, res) => res.render('loja/descadastro', { titulo: 'Cancelar novidades', semIndexar: true, token: linhaUnica(req.query.token).slice(0, 60), feito: false });
export async function cancelar(req, res) {
  await Conteudo.cancelarInscricao(linhaUnica(req.body.token));
  res.render('loja/descadastro', { titulo: 'Cancelar novidades', semIndexar: true, token: '', feito: true });
}

export const robots = (req, res) => res.type('text').send(`User-agent: *\nDisallow: /admin\nDisallow: /conta\nDisallow: /carrinho\nDisallow: /checkout\nDisallow: /pedido\nDisallow: /busca\nSitemap: ${env.url}/sitemap.xml\n`);
export async function sitemap(req, res) {
  const [menu, produtos] = await Promise.all([Catalogo.menu(), Produto.paraSitemap()]);
  const urls = ['/', '/produtos', '/lancamentos', '/mais-vendidos', '/promocoes', '/avaliacoes', '/contato', ...((await Configuracao.carregar()).pontos_ativo ? ['/pontos'] : []), ...Object.keys(POLITICAS).map(p => `/politicas/${p}`),
    ...menu.flatMap(c => [c.url, ...(c.usa_marcas ? [] : c.itens.map(i => i.url))])];
  const linha = (u, data) => `<url><loc>${env.url}${u}</loc>${data ? `<lastmod>${new Date(data).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => linha(u)).join('')}${produtos.map(p => linha(`/produto/${p.slug}`, p.atualizado_em)).join('')}</urlset>`);
}

// Inscritos nas novidades e as mensagens enviadas a eles.
import { env } from '../../config/env.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Campanha from '../../models/Campanha.js';
import * as Conteudo from '../../models/Conteudo.js';
import * as Cupom from '../../models/Cupom.js';
import { auditar } from '../../services/auditoria.js';
import * as campanhas from '../../services/campanhas.js';
import { enviarCsv } from '../../services/csv.js';
import * as email from '../../services/email.js';
import { sugestoes } from '../../services/links.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { dataHora, hojeLocal, telefone } from '../../utils/formatos.js';
import { id, linhaUnica, linkSeguro, marcado, texto, textoLongo, validar, z } from '../../utils/validacao.js';
import { segundoPlano } from '../../utils/segundoPlano.js';

export async function lista(req, res) {
  const pagina = Math.max(parseInt(req.query.pagina, 10) || 1, 1);
  const [inscritos, mensagens] = await Promise.all([Conteudo.inscritos({ pagina }), Campanha.recentes()]);
  res.render('admin/novidades/lista', { titulo: 'Novidades', ...inscritos, campanhas: mensagens, pagina, query: {} });
}
export async function exportar(req, res) {
  await auditar(req, 'exportou', 'novidades', null);
  enviarCsv(res, `novidades-${hojeLocal()}`, { nome: 'Nome', email: 'E-mail', whatsapp: 'WhatsApp', consentimento_em: 'Autorizou em', descadastro: 'Link de descadastro' },
    (await Conteudo.todosInscritos()).map(i => ({ ...i, whatsapp: telefone(i.whatsapp), consentimento_em: dataHora(i.consentimento_em), descadastro: `${env.url}/novidades/cancelar?token=${i.token}` })));
}

async function formulario(res, extras = {}) {
  const [publico, cupons, enderecos] = await Promise.all([Conteudo.publico(), Cupom.valendo(), sugestoes()]);
  res.render('admin/novidades/nova', { titulo: 'Nova mensagem', publico, cupons, sugestoes: enderecos, dados: { por_email: '1' }, erros: {}, mensagem: null, testado: null, ...extras });
}
export const nova = (req, res) => formulario(res);

const Mensagem = z.object({
  assunto: texto(120, 3), mensagem: textoLongo(2000, 5), cupom: z.preprocess(v => linhaUnica(v) || null, z.string().max(30).nullable()),
  link: z.preprocess(v => linhaUnica(v) || null, z.union([z.null(), linkSeguro], 'Use um caminho do site, como /promocoes, ou um endereço https://.')), por_email: marcado, por_whatsapp: marcado
});
export async function criar(req, res) {
  try {
    const d = validar(Mensagem, req.body), teste = req.body.acao === 'teste';
    if (d.cupom && !(await Cupom.valendo()).some(c => c.codigo === d.cupom)) throw new ErroNegocio('Esse cupom não está mais valendo.', { campos: { cupom: 'Escolha outro.' } });
    if ((d.por_email || teste) && env.producao && !email.configurado) throw new ErroNegocio('O e-mail da loja ainda não foi configurado no servidor (SMTP). Envie só por WhatsApp ou configure o .env.');
    if (teste) {
      await campanhas.enviarEmail({ ...d, cupom_codigo: d.cupom, nome: req.eu.nome, email: req.eu.email, token: 'teste' });
      return await formulario(res, { dados: req.body, testado: `Teste enviado para ${req.eu.email}. Ninguém mais recebeu.` });
    }
    if (!d.por_email && !d.por_whatsapp) throw new ErroNegocio('Escolha por onde enviar.', { campos: { por_email: 'Marque e-mail, WhatsApp ou os dois.' } });
    const publico = await Conteudo.publico();
    if (!(d.por_email && publico.email) && !(d.por_whatsapp && publico.whatsapp)) throw new ErroNegocio('Ainda não há ninguém para receber por esse meio.');
    const novo = await Campanha.criar(d, req.eu.id);
    await auditar(req, 'enviou', 'novidades', novo, null, { assunto: d.assunto, email: d.por_email, whatsapp: d.por_whatsapp });
    // Os e-mails saem em segundo plano; a rotina do servidor continua de onde parar.
    if (d.por_email && !env.teste) segundoPlano(campanhas.enviarFila().catch(email.registrarFalha));
    avisarNaProxima(req, d.por_email ? 'Mensagem criada. Os e-mails estão saindo aos poucos.' : 'Conversas prontas. Abra uma por uma para enviar.');
    res.redirect(`/admin/novidades/${novo}`);
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    return formulario(res.status(erro.status), { dados: req.body, erros: erro.campos, mensagem: erro.message });
  }
}

async function daRota(req) {
  const c = await Campanha.porId(validar(z.object({ id }), { id: req.params.id }).id);
  if (!c) throw naoEncontrado('Mensagem não encontrada.');
  return c;
}
export async function ver(req, res) {
  const c = await daRota(req);
  const conversas = c.por_whatsapp ? (await Campanha.conversas(c.id)).map(e => ({ ...e, url: campanhas.linkWhatsapp(e) })) : [];
  res.render('admin/novidades/ver', { titulo: c.assunto, c, conversas });
}
export async function parar(req, res) {
  const c = await daRota(req);
  await Campanha.parar(c.id);
  await auditar(req, 'parou o envio', 'novidades', c.id);
  avisarNaProxima(req, 'Envio parado.');
  res.redirect(`/admin/novidades/${c.id}`);
}
export async function repetir(req, res) {
  const c = await daRota(req);
  await Campanha.repetirFalhas(c.id);
  avisarNaProxima(req, 'Os e-mails que falharam voltaram para a fila.');
  res.redirect(`/admin/novidades/${c.id}`);
}
export async function marcarConversa(req, res) {
  const c = await daRota(req);
  await Campanha.marcarConversa(c.id, validar(z.object({ id }), { id: req.params.envio }).id);
  res.redirect(303, `/admin/novidades/${c.id}`);
}

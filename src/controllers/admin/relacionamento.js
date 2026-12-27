// Clientes, avaliações e mensagens do contato.
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Avaliacao from '../../models/Avaliacao.js';
import * as Cliente from '../../models/Cliente.js';
import * as Conteudo from '../../models/Conteudo.js';
import * as Pedido from '../../models/Pedido.js';
import * as Pontos from '../../models/Pontos.js';
import { auditar } from '../../services/auditoria.js';
import { enviarCsv } from '../../services/csv.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { dataHora, hojeLocal, telefone } from '../../utils/formatos.js';
import { id, linhaUnica, textoLongoOpcional, validar, z } from '../../utils/validacao.js';

const pagina = req => Math.max(parseInt(req.query.pagina, 10) || 1, 1);
const idDaRota = req => validar(z.object({ id }), { id: req.params.id }).id;

export async function clientes(req, res) {
  const f = { busca: linhaUnica(req.query.busca).slice(0, 80), pagina: pagina(req) };
  res.render('admin/clientes/lista', { titulo: 'Clientes', ...await Cliente.listar(f), ...f, query: req.query });
}
export async function cliente(req, res) {
  const c = await Cliente.porId(idDaRota(req));
  if (!c) throw naoEncontrado('Cliente não encontrado.');
  await auditar(req, 'consultou', 'cliente', c.id);
  const [enderecos, pedidos, saldo, extrato] = await Promise.all([Cliente.enderecos(c.id), Pedido.doCliente(c.id), Pontos.saldo(c.id), Pontos.extrato(c.id, 15)]);
  const { senha_hash, ...dados } = c;
  res.render('admin/clientes/ver', { titulo: c.nome, c: dados, enderecos, pedidos, saldo, extrato });
}
export async function anonimizar(req, res) {
  const c = await Cliente.porId(idDaRota(req));
  if (!c) throw naoEncontrado('Cliente não encontrado.');
  if (!await Cliente.anonimizar(c.id, { pelaEquipe: true })) throw new ErroNegocio('Esse cliente tem um pedido em andamento. Conclua o pedido antes de remover os dados.', { status: 409 });
  await auditar(req, 'removeu os dados pessoais', 'cliente', c.id);
  avisarNaProxima(req, 'Dados pessoais removidos. Os pedidos ficaram sem identificação.');
  res.redirect('/admin/clientes');
}

export const avaliacoes = async (req, res) => res.render('admin/avaliacoes', { titulo: 'Avaliações', lista: await Avaliacao.paraModerar() });
export async function moderar(req, res) {
  const a = await Avaliacao.porId(idDaRota(req));
  if (!a) throw naoEncontrado('Avaliação não encontrada.');
  const d = validar(z.object({ status: z.enum(['pendente', 'aprovada', 'recusada']), resposta: textoLongoOpcional(1000) }), req.body);
  await Avaliacao.moderar(a.id, d);
  await auditar(req, 'moderou', 'avaliação', a.id, a, d);
  avisarNaProxima(req, `Avaliação ${d.status}.`);
  res.redirect('/admin/avaliacoes');
}

export const mensagens = async (req, res) => res.render('admin/mensagens', { titulo: 'Mensagens', ...await Conteudo.mensagens({ pagina: pagina(req) }), pagina: pagina(req), query: {} });
export async function marcarMensagem(req, res) {
  await Conteudo.marcarLida(idDaRota(req), req.body.lida === '1');
  res.redirect('/admin/mensagens');
}
export async function excluirMensagem(req, res) {
  const m = idDaRota(req);
  await Conteudo.excluirMensagem(m);
  await auditar(req, 'excluiu', 'mensagem', m);
  avisarNaProxima(req, 'Mensagem excluída.');
  res.redirect('/admin/mensagens');
}
export async function exportarMensagens(req, res) {
  await auditar(req, 'exportou', 'mensagem', null);
  enviarCsv(res, `mensagens-${hojeLocal()}`, { criado_em: 'Data', nome: 'Nome', email: 'E-mail', telefone: 'Telefone', assunto: 'Assunto', mensagem: 'Mensagem' },
    (await Conteudo.todasMensagens()).map(m => ({ ...m, criado_em: dataHora(m.criado_em), telefone: telefone(m.telefone) })));
}

import { env } from '../../config/env.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Funcionario from '../../models/Funcionario.js';
import * as Sessao from '../../models/Sessao.js';
import * as Token from '../../models/Token.js';
import { auditar } from '../../services/auditoria.js';
import * as emailServico from '../../services/email.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { dataOpcional, email, id, telefoneOpcional, texto, textoOpcional, validar, z } from '../../utils/validacao.js';
import { segundoPlano } from '../../utils/segundoPlano.js';

const Dados = z.object({ nome: texto(120, 3), email, telefone: telefoneOpcional, cargo: textoOpcional(80), admissao: dataOpcional, perfil_id: id });
const HORAS_CONVITE = 48;

async function daRota(req) {
  const f = await Funcionario.porId(validar(z.object({ id }), { id: req.params.id }).id);
  if (!f) throw naoEncontrado('Funcionário não encontrado.');
  return f;
}
/** Manda o convite por e-mail. Sem servidor de e-mail, mostra o link uma vez para o proprietário entregar. */
async function convidar(req, f, texto) {
  const token = await Token.criar('senha_admin', f.id, HORAS_CONVITE * 60);
  if (emailServico.configurado || env.teste) {
    segundoPlano(emailServico.convite(f.email, f.nome, token).catch(emailServico.registrarFalha));
    return avisarNaProxima(req, `${texto} O link para criar a senha foi enviado para ${f.email} e vale por ${HORAS_CONVITE} horas.`);
  }
  avisarNaProxima(req, `${texto} O e-mail ainda não está configurado. Entregue este link à pessoa, por um canal seguro (vale por ${HORAS_CONVITE} horas e um único uso): ${env.url}/admin/redefinir?token=${token}`);
}
async function manterProprietario(f) {
  if (f.proprietario && f.ativo && !await Funcionario.outrosProprietarios(f.id)) throw new ErroNegocio('A loja precisa de pelo menos um proprietário ativo.', { status: 409 });
}

export const lista = async (req, res) => res.render('admin/equipe/lista', { titulo: 'Funcionários', equipe: await Funcionario.listar() });
const formulario = async (res, atual, extras = {}) => res.render('admin/equipe/form', { titulo: atual ? atual.nome : 'Novo funcionário', atual, dados: atual || {}, erros: {}, mensagem: null, perfis: await Funcionario.perfis(), ...extras });
export const novo = (req, res) => formulario(res, null);
export const editar = async (req, res) => formulario(res, await daRota(req));

export async function salvar(req, res) {
  const atual = req.params.id ? await daRota(req) : null;
  try {
    const d = validar(Dados, req.body);
    const perfil = await Funcionario.perfil(d.perfil_id);
    if (!perfil) throw new ErroNegocio('Escolha o perfil.', { campos: { perfil_id: 'Escolha o perfil.' } });
    if (atual && !perfil.proprietario) await manterProprietario(atual);
    let fid = atual?.id;
    try {
      if (atual) await Funcionario.atualizar(fid, d);
      else fid = await Funcionario.criar(d);
    } catch (erro) {
      if (erro.code === 'ER_DUP_ENTRY') throw new ErroNegocio('Já existe um funcionário com esse e-mail.', { campos: { email: 'Já cadastrado.' } });
      throw erro;
    }
    await auditar(req, atual ? 'editou' : 'criou', 'funcionário', fid, atual, d);
    if (atual) avisarNaProxima(req, 'Funcionário salvo.');
    else await convidar(req, { id: fid, ...d }, 'Funcionário cadastrado.');
    res.redirect('/admin/funcionarios');
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    return formulario(res.status(erro.status), atual, { dados: req.body, erros: erro.campos, mensagem: erro.message });
  }
}
export async function alternar(req, res) {
  const f = await daRota(req);
  if (f.id === req.eu.id) throw new ErroNegocio('Você não pode desativar o próprio acesso.', { status: 409 });
  await manterProprietario(f);
  await Funcionario.definirAtivo(f.id, !f.ativo);
  if (f.ativo) await Sessao.encerrarDoUsuario('admin', f.id);
  await auditar(req, f.ativo ? 'desativou' : 'reativou', 'funcionário', f.id);
  avisarNaProxima(req, f.ativo ? `${f.nome} não entra mais no painel.` : `${f.nome} pode entrar de novo.`);
  res.redirect('/admin/funcionarios');
}
/** Para celular perdido ou senha comprometida: apaga a verificação em duas etapas, encerra as sessões e manda novo link. */
export async function redefinirAcesso(req, res) {
  const f = await daRota(req);
  if (!f.ativo) throw new ErroNegocio('Reative o funcionário antes de redefinir o acesso.');
  if (f.id === req.eu.id) throw new ErroNegocio('Para o seu próprio acesso, use Minha conta.', { status: 409 });
  await Funcionario.zerarTotp(f.id);
  await Funcionario.definirSenha(f.id, null);
  await Sessao.encerrarDoUsuario('admin', f.id);
  await auditar(req, 'redefiniu o acesso', 'funcionário', f.id);
  await convidar(req, f, `Acesso de ${f.nome} redefinido.`);
  res.redirect('/admin/funcionarios');
}

export const perfis = async (req, res) => res.render('admin/equipe/perfis', { titulo: 'Perfis e permissões', perfis: await Funcionario.perfis(), PERMISSOES: Funcionario.PERMISSOES });
export async function salvarPerfil(req, res) {
  const p = await Funcionario.perfil(validar(z.object({ id }), { id: req.params.id }).id);
  if (!p) throw naoEncontrado('Perfil não encontrado.');
  if (p.proprietario) throw new ErroNegocio('O proprietário sempre tem todas as permissões.', { status: 409 });
  const lista = [req.body.permissoes ?? []].flat().filter(x => Object.hasOwn(Funcionario.PERMISSOES, x));
  await Funcionario.salvarPermissoes(p.id, lista);
  await auditar(req, 'editou permissões', 'perfil', p.id, { permissoes: p.permissoes }, { permissoes: lista });
  avisarNaProxima(req, `Permissões de ${p.nome} salvas.`);
  res.redirect('/admin/perfis');
}

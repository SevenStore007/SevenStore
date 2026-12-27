import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { encerrarSessao, renovarSessao } from '../../config/sessao.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Funcionario from '../../models/Funcionario.js';
import * as Sessao from '../../models/Sessao.js';
import * as Token from '../../models/Token.js';
import { auditar } from '../../services/auditoria.js';
import * as emailServico from '../../services/email.js';
import { cifrar, conferirSenha, decifrar, hashSenha, sha256 } from '../../utils/cripto.js';
import { ErroNegocio } from '../../utils/erros.js';
import { enderecoOtp, gerarSegredo, verificarTotp } from '../../utils/totp.js';
import { email, linhaUnica, senhaInformada, senhaNova, validar, z } from '../../utils/validacao.js';
import { segundoPlano } from '../../utils/segundoPlano.js';

const VALIDADE_PRE = 10 * 60_000;
const mostrar = (res, view, titulo, extras = {}) => res.render(`admin/acesso/${view}`, { titulo, dados: {}, erros: {}, mensagem: null, ...extras });
function reapresentar(res, erro, view, titulo, extras = {}) {
  if (!(erro instanceof ErroNegocio)) throw erro;
  mostrar(res.status(erro.status), view, titulo, { erros: erro.campos, mensagem: erro.message, ...extras });
}

export const telaEntrar = (req, res) => req.eu ? res.redirect('/admin') : mostrar(res, 'entrar', 'Entrar no painel');

/** Primeira etapa. Conta inexistente, desativada, bloqueada e senha errada recebem a mesma resposta. */
export async function entrar(req, res) {
  try {
    const d = validar(z.object({ email, senha: senhaInformada }), req.body);
    const f = await Funcionario.porEmail(d.email);
    const senhaCerta = await conferirSenha(f?.senha_hash, d.senha);
    if (!f?.ativo || Funcionario.bloqueado(f) || !senhaCerta) {
      if (f?.ativo && !Funcionario.bloqueado(f)) {
        await Funcionario.registrarFalha(f.id);
        if (f.tentativas_falhas + 1 >= 5) { req.eu = f; await auditar(req, 'bloqueou por tentativas', 'acesso', f.id); req.eu = null; }
      }
      throw new ErroNegocio('E-mail ou senha incorretos. Depois de 5 erros, o acesso fica bloqueado por 15 minutos.', { status: 401 });
    }
    await renovarSessao(req, { preId: f.id, preEm: Date.now() });
    res.redirect(f.totp_ativo ? '/admin/verificar' : '/admin/configurar-verificacao');
  } catch (erro) { reapresentar(res, erro, 'entrar', 'Entrar no painel', { dados: { email: linhaUnica(req.body.email) } }); }
}

/** Quem acertou a senha e ainda precisa do código. Vale por 10 minutos. */
async function emVerificacao(req) {
  const f = req.session.preId && Date.now() - req.session.preEm < VALIDADE_PRE ? await Funcionario.porId(req.session.preId) : null;
  return f?.ativo && !Funcionario.bloqueado(f) ? f : null;
}
async function concluir(req, f) {
  await Funcionario.registrarAcesso(f.id);
  await renovarSessao(req, { funcionarioId: f.id, desde: Date.now() });
  req.eu = f;
  await auditar(req, 'entrou', 'acesso', f.id);
}

export async function telaVerificar(req, res) {
  const f = await emVerificacao(req);
  if (!f) return res.redirect('/admin/entrar');
  if (!f.totp_ativo) return res.redirect('/admin/configurar-verificacao');
  mostrar(res, 'verificar', 'Verificação em duas etapas');
}
export async function verificar(req, res) {
  const f = await emVerificacao(req);
  if (!f?.totp_ativo) return res.redirect('/admin/entrar');
  const codigo = linhaUnica(req.body.codigo).replace(/[\s-]/g, '').toUpperCase();
  const passo = verificarTotp(decifrar(f.totp_segredo), codigo, f.totp_ultimo_passo);
  const certo = passo !== null ? await Funcionario.usarPasso(f.id, passo) : /^[A-Z0-9]{10}$/.test(codigo) && await Funcionario.usarCodigoReserva(f.id, sha256(codigo));
  if (!certo) {
    await Funcionario.registrarFalha(f.id);
    return mostrar(res.status(401), 'verificar', 'Verificação em duas etapas', { mensagem: 'Código incorreto ou já usado. Espere o próximo código e tente de novo.' });
  }
  await concluir(req, f);
  if (passo === null) avisarNaProxima(req, 'Você usou um código de reserva. Ele não vale mais.');
  res.redirect('/admin');
}

async function dadosConfiguracao(f) {
  // O mesmo segredo continua valendo se a página for recarregada antes de ativar.
  const segredo = f.totp_segredo ? decifrar(f.totp_segredo) : gerarSegredo();
  if (!f.totp_segredo) await Funcionario.guardarTotp(f.id, cifrar(segredo));
  return { segredo: segredo.match(/.{4}/g).join(' '), qr: await QRCode.toDataURL(enderecoOtp(segredo, f.email), { margin: 1, width: 240 }) };
}
export async function telaConfigurar(req, res) {
  const f = await emVerificacao(req);
  if (!f || f.totp_ativo) return res.redirect('/admin/entrar');
  mostrar(res, 'configurar', 'Proteja o seu acesso', await dadosConfiguracao(f));
}
export async function configurar(req, res) {
  const f = await emVerificacao(req);
  if (!f?.totp_segredo || f.totp_ativo) return res.redirect('/admin/entrar');
  const passo = verificarTotp(decifrar(f.totp_segredo), linhaUnica(req.body.codigo).replace(/\s/g, ''));
  if (passo === null) {
    return mostrar(res.status(422), 'configurar', 'Proteja o seu acesso', { ...await dadosConfiguracao(f), mensagem: 'Código incorreto. Confira se o relógio do celular está no automático.' });
  }
  const codigos = Array.from({ length: 8 }, () => randomBytes(8).toString('hex').toUpperCase().slice(0, 10));
  await Funcionario.ativarTotp(f.id, passo, codigos.map(sha256));
  await concluir(req, f);
  await auditar(req, 'ativou a verificação em duas etapas', 'acesso', f.id);
  mostrar(res, 'codigos', 'Guarde seus códigos de reserva', { codigos: codigos.map(c => `${c.slice(0, 5)}-${c.slice(5)}`) });
}

export const telaEsqueci = (req, res) => mostrar(res, 'esqueci', 'Recuperar acesso', { enviado: false });
export async function esqueci(req, res) {
  try {
    const d = validar(z.object({ email }), req.body);
    const f = await Funcionario.porEmail(d.email);
    if (f?.ativo) segundoPlano(Token.criar('senha_admin', f.id, 30).then(t => emailServico.recuperarSenha(f.email, t, 'admin')).catch(emailServico.registrarFalha));
    mostrar(res, 'esqueci', 'Recuperar acesso', { enviado: true });
  } catch (erro) { reapresentar(res, erro, 'esqueci', 'Recuperar acesso', { enviado: false }); }
}

export async function telaRedefinir(req, res) {
  const valido = Boolean(await Token.consultar('senha_admin', req.query.token));
  res.set('Referrer-Policy', 'no-referrer');
  mostrar(res.status(valido ? 200 : 410), 'redefinir', 'Criar senha', { valido, dados: { token: linhaUnica(req.query.token) } });
}
/** Troca só a senha. A verificação em duas etapas continua exigida no próximo acesso. */
export async function redefinir(req, res) {
  try {
    const d = validar(z.object({ token: z.string().max(60), senha: senhaNova, confirmar: z.string().optional() })
      .refine(x => x.senha === x.confirmar, { path: ['confirmar'], message: 'As senhas não são iguais.' }), req.body);
    const id = await Token.consumir('senha_admin', d.token);
    if (!id) throw new ErroNegocio('Esse link venceu ou já foi usado. Peça um novo.', { status: 410 });
    await Funcionario.definirSenha(id, await hashSenha(d.senha));
    await Sessao.encerrarDoUsuario('admin', id);
    req.eu = await Funcionario.porId(id);
    await auditar(req, 'criou nova senha pelo link', 'acesso', id);
    avisarNaProxima(req, 'Senha criada. Entre para continuar.');
    res.redirect('/admin/entrar');
  } catch (erro) { reapresentar(res, erro, 'redefinir', 'Criar senha', { valido: true, dados: { token: linhaUnica(req.body.token) } }); }
}

export async function sair(req, res) {
  if (req.eu) await auditar(req, 'saiu', 'acesso', req.eu.id);
  await encerrarSessao(req);
  res.redirect('/admin/entrar');
}

export const telaMinhaConta = (req, res) => res.render('admin/minha-conta', { titulo: 'Minha conta', erros: {}, mensagem: null });
export async function trocarSenha(req, res) {
  try {
    const d = validar(z.object({ senha_atual: senhaInformada, senha: senhaNova, confirmar: z.string().optional() })
      .refine(x => x.senha === x.confirmar, { path: ['confirmar'], message: 'As senhas não são iguais.' }), req.body);
    if (!await conferirSenha(req.eu.senha_hash, d.senha_atual)) throw new ErroNegocio('A senha atual não confere.', { campos: { senha_atual: 'Não confere.' } });
    await Funcionario.definirSenha(req.eu.id, await hashSenha(d.senha));
    await Sessao.encerrarDoUsuario('admin', req.eu.id, sha256(req.sessionID));
    await auditar(req, 'trocou a própria senha', 'acesso', req.eu.id);
    avisarNaProxima(req, 'Senha alterada. As outras sessões foram encerradas.');
    res.redirect('/admin/minha-conta');
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    res.status(erro.status).render('admin/minha-conta', { titulo: 'Minha conta', erros: erro.campos, mensagem: erro.message });
  }
}

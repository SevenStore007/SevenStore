import { encerrarSessao, renovarSessao } from '../../config/sessao.js';
import { env } from '../../config/env.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import { lerCookie } from '../../middlewares/seguranca.js';
import * as Avaliacao from '../../models/Avaliacao.js';
import * as Cliente from '../../models/Cliente.js';
import * as Conteudo from '../../models/Conteudo.js';
import * as Pedido from '../../models/Pedido.js';
import * as Sessao from '../../models/Sessao.js';
import * as Token from '../../models/Token.js';
import * as emailServico from '../../services/email.js';
import { versaoTermos } from '../../services/textosLegais.js';
import { conferirSenha, hashSenha, sha256 } from '../../utils/cripto.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { caminhoInterno, email, id, inteiro, marcado, senhaInformada, senhaNova, telefone, texto, textoLongo, validar, z } from '../../utils/validacao.js';
import { Endereco } from './checkout.js';
import { segundoPlano } from '../../utils/segundoPlano.js';

/** Mostra o formulário de novo com as mensagens e o que a pessoa digitou, menos senhas. */
const comErros = (view, extras = {}) => (req, res, erro) => {
  if (!(erro instanceof ErroNegocio)) throw erro;
  const { senha, senha_atual, confirmar, ...dados } = req.body;
  res.status(erro.status).render(view, { ...extras, semIndexar: true, dados, erros: erro.campos, mensagem: erro.message });
};
const tela = (view, titulo) => (req, res) => req.session.clienteId ? res.redirect('/conta')
  : res.render(view, { titulo, semIndexar: true, dados: { voltar: caminhoInterno(req.query.voltar, '') }, erros: {}, mensagem: null });

/** Mantém o carrinho e o CEP ao entrar, mas com um identificador de sessão novo. */
const iniciar = (req, clienteId) => {
  const { carrinho, cupom, cep, freteId, pedidos } = req.session;
  return renovarSessao(req, { clienteId, carrinho, cupom, cep, freteId, pedidos });
};

// O navegador lembra qual versão dos termos foi aceita, para não pedir de novo a cada entrada.
const COOKIE_TERMOS = env.producao ? '__Host-seven-termos' : 'seven-termos';
const lembrarAceite = (res, versao) => res.cookie(COOKIE_TERMOS, versao, { httpOnly: true, secure: env.producao, sameSite: 'lax', path: '/', maxAge: 365 * 864e5 });
export function pedirAceite(req, res, next) {
  res.locals.pedirAceite = lerCookie(req, COOKIE_TERMOS) !== versaoTermos(res.locals.cfg);
  next();
}

export const telaEntrar = tela('loja/conta/entrar', 'Entrar');
export async function entrar(req, res) {
  try {
    const d = validar(z.object({ email, senha: senhaInformada }), req.body);
    const cliente = await Cliente.porEmail(d.email);
    if (!await conferirSenha(cliente?.senha_hash, d.senha)) throw new ErroNegocio('E-mail ou senha incorretos.', { status: 401 });
    const versao = versaoTermos(res.locals.cfg);
    // Só depois da senha certa: o aviso não conta a ninguém se um e-mail tem cadastro.
    if (cliente.termos_versao !== versao) {
      if (!marcado.parse(req.body.aceite)) {
        res.locals.pedirAceite = true;
        throw new ErroNegocio('Para entrar, aceite os termos de uso e a política de privacidade.', { campos: { aceite: 'Marque para continuar.' } });
      }
      await Cliente.aceitarTermos(cliente.id, versao);
    }
    await iniciar(req, cliente.id);
    lembrarAceite(res, versao);
    res.redirect(caminhoInterno(req.body.voltar, '/conta'));
  } catch (erro) { comErros('loja/conta/entrar', { titulo: 'Entrar' })(req, res, erro); }
}

const Senhas = { senha: senhaNova, confirmar: z.string().optional() };
const conferemSenhas = [d => d.senha === d.confirmar, { path: ['confirmar'], message: 'As senhas não são iguais.' }];

const enviarConfirmacao = async (clienteId, para) => emailServico.confirmarEmail(para, await Token.criar('confirmar_email', clienteId, 24 * 60));

export const telaCadastro = tela('loja/conta/cadastro', 'Criar conta');
export async function cadastrar(req, res) {
  try {
    const d = validar(z.object({ nome: texto(120, 3), email, telefone, ...Senhas, aceite: marcado.refine(Boolean, 'É preciso aceitar os termos de uso e a política de privacidade.'), novidades: marcado }).refine(...conferemSenhas), req.body);
    const senhaHash = await hashSenha(d.senha), termosVersao = versaoTermos(res.locals.cfg);
    let clienteId;
    try {
      clienteId = await Cliente.criar({ ...d, senhaHash, termosVersao });
    } catch (erro) {
      if (erro.code === 'ER_DUP_ENTRY') throw new ErroNegocio('Não foi possível criar a conta com esse e-mail. Se você já tem cadastro, entre ou recupere a senha.', { status: 409 });
      throw erro;
    }
    await iniciar(req, clienteId);
    lembrarAceite(res, termosVersao);
    if (d.novidades) await Conteudo.inscrever({ nome: d.nome, whatsapp: d.telefone, email: d.email });
    segundoPlano(enviarConfirmacao(clienteId, d.email).catch(emailServico.registrarFalha));
    avisarNaProxima(req, 'Conta criada. Boas-vindas à Seven Store.');
    res.redirect(caminhoInterno(req.body.voltar, '/conta'));
  } catch (erro) { comErros('loja/conta/cadastro', { titulo: 'Criar conta' })(req, res, erro); }
}

export const telaEsqueci = tela('loja/conta/esqueci', 'Recuperar senha');
export async function esqueci(req, res) {
  try {
    const d = validar(z.object({ email }), req.body);
    const cliente = await Cliente.porEmail(d.email);
    // Sem esperar o envio: a resposta é igual, e leva o mesmo tempo, exista ou não a conta.
    if (cliente) segundoPlano(Token.criar('senha_cliente', cliente.id, 30).then(t => emailServico.recuperarSenha(cliente.email, t, 'loja')).catch(emailServico.registrarFalha));
    res.render('loja/conta/esqueci', { titulo: 'Recuperar senha', semIndexar: true, dados: {}, erros: {}, mensagem: null, enviado: true });
  } catch (erro) { comErros('loja/conta/esqueci', { titulo: 'Recuperar senha' })(req, res, erro); }
}

export async function telaRedefinir(req, res) {
  const valido = await Token.consultar('senha_cliente', req.query.token);
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  res.status(valido ? 200 : 410).render('loja/conta/redefinir', { titulo: 'Criar nova senha', semIndexar: true, dados: { token: req.query.token }, erros: {}, mensagem: null, valido: Boolean(valido) });
}
export async function redefinir(req, res) {
  try {
    const d = validar(z.object({ token: z.string().max(60), ...Senhas }).refine(...conferemSenhas), req.body);
    const clienteId = await Token.consumir('senha_cliente', d.token);
    if (!clienteId) throw new ErroNegocio('Esse link venceu ou já foi usado. Peça um novo.', { status: 410 });
    await Cliente.definirSenha(clienteId, await hashSenha(d.senha));
    await Sessao.encerrarDoUsuario('loja', clienteId);
    // Quem abriu o link recebeu o e-mail, então o endereço é dele.
    await Cliente.confirmarEmail(clienteId);
    avisarNaProxima(req, 'Senha alterada. Entre com a nova senha.');
    res.redirect('/conta/entrar');
  } catch (erro) { comErros('loja/conta/redefinir', { titulo: 'Criar nova senha', valido: true })(req, res, erro); }
}

export async function sair(req, res) {
  await encerrarSessao(req);
  res.redirect('/');
}

export async function inicio(req, res) {
  const [pedidos, avaliar] = await Promise.all([Pedido.doCliente(req.cliente.id), Avaliacao.pendentesDoCliente(req.cliente.id)]);
  res.render('loja/conta/inicio', { titulo: 'Minha conta', semIndexar: true, pedidos, avaliar });
}

export async function avisos(req, res) {
  const lista = await Pedido.avisos(req.cliente.id);
  const vistoAte = req.cliente.avisos_vistos_ate;
  if (lista[0]?.id > vistoAte) await Cliente.marcarAvisosVistos(req.cliente.id, lista[0].id);
  res.locals.avisosNovos = 0;
  res.render('loja/conta/avisos', { titulo: 'Avisos', semIndexar: true, lista, vistoAte });
}

const dadosTela = { titulo: 'Meus dados' };
export const telaDados = (req, res) => res.render('loja/conta/dados', { ...dadosTela, semIndexar: true, dados: req.cliente, erros: {}, mensagem: null });
export async function salvarDados(req, res) {
  try {
    await Cliente.atualizar(req.cliente.id, validar(z.object({ nome: texto(120, 3), telefone }), req.body));
    avisarNaProxima(req, 'Dados salvos.');
    res.redirect('/conta/dados');
  } catch (erro) { comErros('loja/conta/dados', dadosTela)(req, res, erro); }
}
export async function trocarSenha(req, res) {
  try {
    const d = validar(z.object({ senha_atual: senhaInformada, ...Senhas }).refine(...conferemSenhas), req.body);
    if (!await conferirSenha(req.cliente.senha_hash, d.senha_atual)) throw new ErroNegocio('A senha atual não confere.', { campos: { senha_atual: 'Não confere.' } });
    await Cliente.definirSenha(req.cliente.id, await hashSenha(d.senha));
    await Sessao.encerrarDoUsuario('loja', req.cliente.id, sha256(req.sessionID));
    avisarNaProxima(req, 'Senha alterada. Os outros aparelhos foram desconectados.');
    res.redirect('/conta/dados');
  } catch (erro) {
    Object.assign(req.body, { nome: req.cliente.nome, telefone: req.cliente.telefone });
    comErros('loja/conta/dados', dadosTela)(req, res, erro);
  }
}

export async function pedirConfirmacao(req, res) {
  if (!req.cliente.email_confirmado_em) segundoPlano(enviarConfirmacao(req.cliente.id, req.cliente.email).catch(emailServico.registrarFalha));
  avisarNaProxima(req, 'Enviamos um link para o seu e-mail. Ele vale por 24 horas.');
  res.redirect('/conta/dados');
}
/** Exige o link e a conta aberta. Assim, quem usa o e-mail de outra pessoa não ganha nada se ela clicar no link. */
export async function confirmarEmail(req, res) {
  const t = await Token.consultar('confirmar_email', req.query.token);
  const certo = t?.usuario_id === req.cliente.id && await Token.consumir('confirmar_email', req.query.token);
  if (certo) await Cliente.confirmarEmail(req.cliente.id);
  avisarNaProxima(req, certo ? 'E-mail confirmado.' : 'Esse link venceu, já foi usado ou é de outra conta. Peça um novo.', certo ? 'ok' : 'erro');
  res.redirect('/conta/dados');
}

export async function enderecos(req, res) {
  res.render('loja/conta/enderecos', { titulo: 'Endereços', semIndexar: true, enderecos: await Cliente.enderecos(req.cliente.id) });
}
async function enderecoDaRota(req) {
  if (!req.params.id) return null;
  const e = await Cliente.endereco(req.cliente.id, validar(z.object({ id }), req.params).id);
  if (!e) throw naoEncontrado('Endereço não encontrado.');
  return e;
}
export async function telaEndereco(req, res) {
  res.render('loja/conta/endereco', { titulo: 'Endereço', semIndexar: true, dados: await enderecoDaRota(req) || { apelido: 'Casa' }, erros: {}, mensagem: null });
}
export async function salvarEndereco(req, res) {
  const atual = await enderecoDaRota(req);
  try {
    const d = validar(Endereco.extend({ apelido: texto(40), principal: marcado }), req.body);
    if (!atual && (await Cliente.enderecos(req.cliente.id)).length >= 10) throw new ErroNegocio('Você já tem 10 endereços. Remova um para cadastrar outro.');
    await Cliente.salvarEndereco(req.cliente.id, d, atual?.id);
    avisarNaProxima(req, 'Endereço salvo.');
    res.redirect('/conta/enderecos');
  } catch (erro) { comErros('loja/conta/endereco', { titulo: 'Endereço' })(req, res, erro); }
}
export async function removerEndereco(req, res) {
  const e = await enderecoDaRota(req);
  await Cliente.removerEndereco(req.cliente.id, e.id);
  avisarNaProxima(req, 'Endereço removido.');
  res.redirect('/conta/enderecos');
}

export async function telaAvaliar(req, res) {
  res.render('loja/conta/avaliar', { titulo: 'Avaliar compras', semIndexar: true, pendentes: await Avaliacao.pendentesDoCliente(req.cliente.id) });
}
export async function avaliar(req, res) {
  const d = validar(z.object({ pedido_id: id, produto_id: id, nota: inteiro(1, 5), texto: textoLongo(1000, 5) }), req.body);
  const pode = (await Avaliacao.pendentesDoCliente(req.cliente.id)).some(p => p.pedido_id === d.pedido_id && p.produto_id === d.produto_id);
  if (!pode) throw new ErroNegocio('Só é possível avaliar, uma vez, produtos que você comprou e recebeu.', { status: 403 });
  await Avaliacao.criar({ pedidoId: d.pedido_id, produtoId: d.produto_id, clienteId: req.cliente.id, nota: d.nota, texto: d.texto });
  avisarNaProxima(req, 'Avaliação enviada. Ela aparece no site depois da moderação.');
  res.redirect('/conta/avaliar');
}

export async function exportar(req, res) {
  res.set('Content-Disposition', 'attachment; filename="meus-dados-seven-store.json"');
  res.type('json').send(JSON.stringify(await Cliente.exportar(req.cliente.id), null, 2));
}
export async function excluir(req, res) {
  try {
    const d = validar(z.object({ senha_atual: senhaInformada }), req.body);
    if (!await conferirSenha(req.cliente.senha_hash, d.senha_atual)) throw new ErroNegocio('A senha não confere.', { campos: { excluir: 'Não confere.' } });
    if (!await Cliente.anonimizar(req.cliente.id)) throw new ErroNegocio('Você tem um pedido em andamento. A conta pode ser excluída depois da entrega.', { status: 409 });
    await encerrarSessao(req);
    res.redirect('/');
  } catch (erro) {
    Object.assign(req.body, { nome: req.cliente.nome, telefone: req.cliente.telefone });
    comErros('loja/conta/dados', dadosTela)(req, res, erro);
  }
}

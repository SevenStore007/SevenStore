import multer from 'multer';
import { encerrarSessao } from '../config/sessao.js';
import * as Avaliacao from '../models/Avaliacao.js';
import * as AvisoEstoque from '../models/AvisoEstoque.js';
import * as Conteudo from '../models/Conteudo.js';
import * as Devolucao from '../models/Devolucao.js';
import * as Estoque from '../models/Estoque.js';
import * as Funcionario from '../models/Funcionario.js';
import * as Pontos from '../models/Pontos.js';
import { TAMANHO_MAXIMO } from '../services/imagens.js';
import { MAX_IMAGENS } from '../models/Produto.js';
import { ErroNegocio } from '../utils/erros.js';
import { consumirAviso } from './locais.js';

const DURACAO_MAXIMA = 12 * 3600e3;

/** Lê a pessoa no banco a cada requisição: desativar alguém ou mudar um perfil vale na hora. */
export async function carregarFuncionario(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (req.session.funcionarioId) {
    const eu = await Funcionario.porId(req.session.funcionarioId);
    if (!eu?.ativo || !eu.totp_ativo || Date.now() - req.session.desde > DURACAO_MAXIMA) {
      await encerrarSessao(req);
      return res.redirect('/admin/entrar');
    }
    req.eu = res.locals.eu = eu;
  }
  res.locals.pode = permissao => Funcionario.pode(req.eu, permissao);
  next();
}

const receber = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAMANHO_MAXIMO, files: MAX_IMAGENS, fields: 40, fieldSize: 20_000, parts: 50 } }).any();
/** Só quem já entrou envia arquivos. Roda antes do CSRF porque o token vem dentro do formulário. */
export function arquivos(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  if (!req.eu) return next(new ErroNegocio('Entre no painel para enviar arquivos.', { status: 403 }));
  receber(req, res, next);
}

export async function locaisAdmin(req, res, next) {
  const { pode } = res.locals;
  const contar = (permissao, fn) => pode(permissao) ? fn() : 0;
  if (req.eu && req.method === 'GET') {
    const [estoque, avaliacoes, mensagens, devolucoes, reposicao, brindes] = await Promise.all([
      contar('estoque.ver', Estoque.totalBaixos), contar('avaliacoes.moderar', Avaliacao.pendentes), contar('mensagens.ver', Conteudo.naoLidas), contar('pedidos.ver', Devolucao.pendentes),
      contar('mensagens.ver', AvisoEstoque.conversasPendentes), contar('pontos.editar', Pontos.brindesPendentes)
    ]);
    res.locals.pendentes = { estoque, avaliacoes, mensagens, devolucoes, reposicao, brindes };
  }
  res.locals.pendentes ??= {};
  res.locals.caminho = req.baseUrl + (req.path === '/' ? '' : req.path);
  res.locals.aviso = req.method === 'GET' ? consumirAviso(req) : null;
  next();
}

export function exigirEntrada(req, res, next) {
  if (req.eu) return next();
  if (req.method === 'GET' && req.accepts('html')) return res.redirect('/admin/entrar');
  next(new ErroNegocio('Sua sessão terminou. Entre de novo.', { status: 401 }));
}

/** Toda rota do painel declara a permissão que exige. Um teste confere que nenhuma ficou de fora. */
export function exigir(permissao) {
  const guarda = (req, res, next) => Funcionario.pode(req.eu, permissao) ? next() : next(new ErroNegocio('Seu perfil não tem permissão para isso.', { status: 403 }));
  return Object.assign(guarda, { permissao });
}
export const soProprietario = Object.assign(
  (req, res, next) => req.eu?.proprietario ? next() : next(new ErroNegocio('Só o proprietário pode fazer isso.', { status: 403 })), { permissao: 'proprietario' });
export const qualquerFuncionario = Object.assign((req, res, next) => next(), { permissao: 'qualquer' });

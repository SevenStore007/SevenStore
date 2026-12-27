import { env } from '../config/env.js';
import { ErroNegocio, naoEncontrado } from '../utils/erros.js';
import { log } from '../utils/log.js';

export const rotaInexistente = (req, res, next) => next(naoEncontrado());

const TITULOS = { 403: 'Acesso negado', 404: 'Página não encontrada', 409: 'Não foi possível concluir', 422: 'Confira os dados', 429: 'Calma aí' };

// O Express reconhece o tratador de erros pelos quatro parâmetros.
export function tratarErros(erro, req, res, next) {
  if (res.headersSent) return next(erro);
  let status = 500, mensagem = 'Algo deu errado do nosso lado. Tente de novo em instantes.';
  if (erro instanceof ErroNegocio) ({ status, message: mensagem } = erro);
  else if (erro.name === 'MulterError' || erro.type === 'entity.too.large') [status, mensagem] = [413, 'O arquivo é grande demais ou há arquivos demais.'];
  else if (erro.status >= 400 && erro.status < 500) [status, mensagem] = [erro.status, 'Não entendemos essa requisição.'];
  if (status >= 500) log.error({ metodo: req.method, rota: req.route?.path || req.path, erro: erro.message, pilha: env.producao ? undefined : erro.stack }, 'Erro não tratado');

  res.status(status);
  if (req.accepts(['html', 'json']) === 'json') return res.json({ erro: mensagem });
  const admin = req.originalUrl.startsWith('/admin') && res.locals.eu;
  res.render(admin ? 'admin/erro' : 'erro', { titulo: TITULOS[status] || 'Erro', mensagem, status }, (falha, html) => {
    if (falha) return res.type('text').send(mensagem);
    res.send(html);
  });
}

import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { LimitesNoBanco } from '../services/limitesNoBanco.js';
import { sha256 } from '../utils/cripto.js';
import { ErroNegocio } from '../utils/erros.js';

// Nos testes os limites ficam desligados, menos no teste que os verifica.
export const controle = { ativo: !env.teste };

let quantos = 0;
const limite = (minutos, maximo, { chave, naMemoria = false, ...opcoes } = {}) => rateLimit({
  // Em funções, cada cópia do site teria a própria contagem. Os limites que protegem contas e formulários ficam no banco.
  ...(env.vercel && !naMemoria && { store: new LimitesNoBanco(`limite-${++quantos}`) }),
  windowMs: minutos * 60_000,
  limit: maximo,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => !controle.ativo,
  keyGenerator: req => chave?.(req) || ipKeyGenerator(req.ip),
  handler: (req, res, next) => next(new ErroNegocio('Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.', { status: 429 })),
  ...opcoes
});
const porEmail = req => typeof req.body?.email === 'string' && req.body.email ? `email:${sha256(req.body.email.trim().toLowerCase())}` : null;

export const geral = limite(1, 300, { naMemoria: true });
/** Por IP e por conta: trocar de IP não libera novas tentativas na mesma conta. Acertos não contam. */
export const entrar = [limite(15, 20, { skipSuccessfulRequests: true }), limite(15, 8, { chave: porEmail, skipSuccessfulRequests: true })];
export const cadastro = limite(60, 10);
export const recuperar = [limite(60, 10), limite(60, 3, { chave: porEmail })];
export const formulario = limite(10, 8);
export const consulta = limite(1, 30);
export const checkout = limite(10, 15);
export const cupom = limite(10, 20);
export const verificacao = limite(15, 15);
export const webhook = limite(1, 300, { naMemoria: true });

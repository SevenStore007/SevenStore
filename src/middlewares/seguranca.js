import compression from 'compression';
import { randomBytes } from 'node:crypto';
import helmet from 'helmet';
import { env } from '../config/env.js';
import { assinar, iguais } from '../utils/cripto.js';
import { ErroNegocio } from '../utils/erros.js';

export const cabecalhos = [
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], fontSrc: ["'self'"], connectSrc: ["'self'"], manifestSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'], formAction: ["'self'"], baseUri: ["'none'"], frameAncestors: ["'none'"], objectSrc: ["'none'"],
        ...(env.producao && { upgradeInsecureRequests: [] })
      }
    },
    strictTransportSecurity: env.producao ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: false,
    frameguard: { action: 'deny' }
  }),
  (req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    next();
  },
  compression()
];

const COOKIE = env.producao ? '__Host-seven-csrf' : 'seven-csrf';
export const lerCookie = (req, nome) => (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(`${nome}=`))?.slice(nome.length + 1);

/**
 * CSRF em duas camadas: a origem da requisição precisa ser o próprio site, e o formulário precisa trazer um token
 * assinado, ligado a um cookie HttpOnly e à pessoa que está na sessão.
 */
export function csrf(req, res, next) {
  let base = lerCookie(req, COOKIE);
  if (!/^[\w-]{43}$/.test(base || '')) {
    base = randomBytes(32).toString('base64url');
    res.cookie(COOKIE, base, { httpOnly: true, secure: env.producao, sameSite: 'lax', path: '/' });
  }
  const token = () => assinar('csrf', `${base}|${req.session?.clienteId || ''}|${req.session?.funcionarioId || ''}`);
  // Getter: depois do login, o token acompanha a sessão nova.
  Object.defineProperty(res.locals, 'csrf', { get: token, enumerable: true, configurable: true });
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const recusado = new ErroNegocio('Sua sessão foi atualizada em outra aba ou expirou. Volte, recarregue a página e tente de novo.', { status: 403 });
  const origem = req.headers.origin;
  if (origem && origem !== 'null' ? !env.origens.includes(origem) : ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return next(recusado);
  if (!iguais(req.body?._csrf || req.headers['x-csrf-token'], token())) return next(recusado);
  delete req.body?._csrf;
  next();
}

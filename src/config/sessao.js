import session from 'express-session';
import { q, um } from './db.js';
import { env } from './env.js';
import { sha256 } from '../utils/cripto.js';

const naoAchou = () => {};

/** Sessões no MySQL. O banco guarda o hash do identificador: quem ler a tabela não consegue usar as sessões. */
class SessoesMysql extends session.Store {
  constructor(area, duracaoMs) {
    super();
    Object.assign(this, { area, duracaoMs });
  }

  get(sid, cb = naoAchou) {
    um('SELECT dados FROM sessoes WHERE id = ? AND area = ? AND expira_em > UTC_TIMESTAMP()', [sha256(sid), this.area]).then(l => cb(null, l?.dados || null), cb);
  }

  set(sid, sessao, cb = naoAchou) {
    const usuario = sessao.clienteId || sessao.funcionarioId || null;
    q(`INSERT INTO sessoes (id, area, usuario_id, dados, expira_em) VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE usuario_id = VALUES(usuario_id), dados = VALUES(dados), expira_em = VALUES(expira_em)`,
    [sha256(sid), this.area, usuario, JSON.stringify(sessao), this.#expira(sessao)]).then(() => cb(null), cb);
  }

  touch(sid, sessao, cb = naoAchou) {
    q('UPDATE sessoes SET expira_em = ? WHERE id = ?', [this.#expira(sessao), sha256(sid)]).then(() => cb(null), cb);
  }

  destroy(sid, cb = naoAchou) {
    q('DELETE FROM sessoes WHERE id = ?', [sha256(sid)]).then(() => cb(null), cb);
  }

  #expira = sessao => sessao.cookie?.expires ? new Date(sessao.cookie.expires) : new Date(Date.now() + this.duracaoMs);
}

const criar = ({ area, nome, caminho, duracaoMs, sameSite }) => session({
  name: nome,
  secret: env.segredoSessao,
  store: new SessoesMysql(area, duracaoMs),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  proxy: env.trustProxy > 0,
  cookie: { path: caminho, httpOnly: true, secure: env.producao, sameSite, maxAge: duracaoMs }
});

// Lax na loja: a pessoa volta do Mercado Pago por um link externo e precisa continuar com a sessão.
export const sessaoLoja = criar({ area: 'loja', nome: env.producao ? '__Host-seven' : 'seven', caminho: '/', duracaoMs: 30 * 864e5, sameSite: 'lax' });
// O painel cai após 30 minutos parado e, em qualquer caso, após 12 horas (ver middlewares/admin.js).
export const sessaoAdmin = criar({ area: 'admin', nome: env.producao ? '__Secure-seven-painel' : 'seven-painel', caminho: '/admin', duracaoMs: 30 * 60_000, sameSite: 'strict' });

/**
 * O express-session manda o cabeçalho do redirecionamento antes de terminar de gravar. O navegador segue na hora,
 * e a página seguinte podia ler a sessão antiga: carrinho vazio logo depois de "Comprar". Aqui, grava primeiro.
 */
export function gravarAntesDeRedirecionar(req, res, next) {
  const redirecionar = res.redirect.bind(res);
  res.redirect = (...destino) => {
    const temDados = req.session && Object.keys(req.session).some(k => k !== 'cookie');
    if (!temDados) return redirecionar(...destino);
    req.session.save(erro => erro ? next(erro) : redirecionar(...destino));
  };
  next();
}

/** Relê a sessão. Usar depois de algo demorado e antes de gravar, para não desfazer o que outra aba salvou no meio. */
export const relerSessao = req => new Promise(ok => req.session.reload(() => ok()));

/** Troca o identificador ao entrar (impede fixação de sessão), mantendo só o que for passado. */
export const renovarSessao = (req, dados) => new Promise((ok, falha) => req.session.regenerate(erro => {
  if (erro) return falha(erro);
  Object.assign(req.session, dados);
  req.session.save(e => e ? falha(e) : ok());
}));
export const encerrarSessao = req => new Promise(ok => req.session.destroy(() => ok()));

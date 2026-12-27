import * as Auditoria from '../models/Auditoria.js';

const plano = v => v === true ? '1' : v === false ? '0' : v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
const igual = (a, b) => plano(a) === plano(b);
// Segredos nunca entram no registro.
const PROIBIDOS = /senha|totp|token|codigos_reserva/;

/** Guarda quem fez o quê e quando. Com antes e depois, registra só o que mudou. */
export async function auditar(req, acao, entidade, entidadeId, antes = null, depois = null) {
  const limpar = o => o && Object.fromEntries(Object.entries(o).filter(([k]) => !PROIBIDOS.test(k)));
  let a = limpar(antes), d = limpar(depois);
  if (a && d) {
    const mudou = Object.keys(d).filter(k => !igual(a[k], d[k]));
    if (!mudou.length) return;
    a = Object.fromEntries(mudou.map(k => [k, a[k] ?? null]));
    d = Object.fromEntries(mudou.map(k => [k, d[k]]));
  }
  await Auditoria.gravar({ funcionarioId: req.eu?.id ?? null, nome: req.eu?.nome ?? 'Sistema', acao, entidade, entidadeId, antes: a, depois: d, ip: req.ip });
}

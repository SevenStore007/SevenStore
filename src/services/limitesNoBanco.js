import { q, um } from '../config/db.js';
import { segundoPlano } from '../utils/segundoPlano.js';
import { sha256 } from '../utils/cripto.js';

/** Contador do limite de tentativas no banco, para valer entre todas as funções do site ao mesmo tempo. */
export class LimitesNoBanco {
  constructor(nome) { this.nome = nome; }

  init({ windowMs }) { this.segundos = Math.ceil(windowMs / 1000); }

  #chave = chave => sha256(`${this.nome}|${chave}`);

  async increment(chave) {
    const id = this.#chave(chave);
    await q(`INSERT INTO limites (chave, contagem, expira_em) VALUES (?, 1, UTC_TIMESTAMP() + INTERVAL ? SECOND) ON DUPLICATE KEY UPDATE
      contagem = IF(expira_em <= UTC_TIMESTAMP(), 1, contagem + 1), expira_em = IF(expira_em <= UTC_TIMESTAMP(), VALUES(expira_em), expira_em)`, [id, this.segundos]);
    const l = await um('SELECT contagem, expira_em FROM limites WHERE chave = ?', [id]);
    return { totalHits: l?.contagem || 1, resetTime: l ? new Date(l.expira_em) : new Date(Date.now() + this.segundos * 1000) };
  }

  decrement(chave) { return segundoPlano(q('UPDATE limites SET contagem = contagem - 1 WHERE chave = ? AND contagem > 0', [this.#chave(chave)]).catch(() => {})); }

  resetKey(chave) { return q('DELETE FROM limites WHERE chave = ?', [this.#chave(chave)]); }
}
export const limparLimites = () => q('DELETE FROM limites WHERE expira_em < UTC_TIMESTAMP()');

import { q, um } from '../config/db.js';
import { sha256, tokenAleatorio } from '../utils/cripto.js';

/** Cria um token de uso único. O banco guarda só o hash; o valor segue por e-mail. */
export async function criar(tipo, usuarioId, minutos) {
  const token = tokenAleatorio();
  await q('DELETE FROM tokens WHERE tipo = ? AND usuario_id = ?', [tipo, usuarioId]);
  await q('INSERT INTO tokens (tipo, usuario_id, hash, expira_em) VALUES (?, ?, ?, UTC_TIMESTAMP() + INTERVAL ? MINUTE)', [tipo, usuarioId, sha256(token), minutos]);
  return token;
}

export const consultar = (tipo, token) => um('SELECT * FROM tokens WHERE tipo = ? AND hash = ? AND usado_em IS NULL AND expira_em > UTC_TIMESTAMP()', [tipo, sha256(String(token || ''))]);

/** Marca como usado de forma atômica: dois envios simultâneos não aproveitam o mesmo link. */
export async function consumir(tipo, token) {
  const t = await consultar(tipo, token);
  if (!t) return null;
  const { affectedRows } = await q('UPDATE tokens SET usado_em = UTC_TIMESTAMP() WHERE id = ? AND usado_em IS NULL', [t.id]);
  return affectedRows ? t.usuario_id : null;
}

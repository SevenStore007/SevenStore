// Mensagens para quem autorizou receber novidades, e o envio de cada pessoa.
import { q, transacao, um } from '../config/db.js';

const RECEBE = 'n.cancelado_em IS NULL';

/** Grava a mensagem e a lista de quem vai receber. Entra só quem está com a autorização valendo agora. */
export const criar = (d, funcionarioId) => transacao(async () => {
  const { insertId } = await q('INSERT INTO campanhas (assunto, mensagem, cupom_codigo, link, por_email, por_whatsapp, funcionario_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [d.assunto, d.mensagem, d.cupom, d.link, d.por_email ? 1 : 0, d.por_whatsapp ? 1 : 0, funcionarioId]);
  if (d.por_email) await q(`INSERT INTO campanha_envios (campanha_id, novidade_id, canal) SELECT ?, n.id, 'email' FROM novidades n WHERE ${RECEBE}`, [insertId]);
  if (d.por_whatsapp) await q(`INSERT INTO campanha_envios (campanha_id, novidade_id, canal) SELECT ?, n.id, 'whatsapp' FROM novidades n WHERE ${RECEBE} AND n.whatsapp IS NOT NULL`, [insertId]);
  return insertId;
});

const contagem = (canal, status) => `CAST(COALESCE(SUM(e.canal = '${canal}' AND e.status = '${status}'${status === 'pendente' ? ` AND ${RECEBE}` : ''}), 0) AS SIGNED) AS ${canal}_${status}`;
const BASE = `SELECT c.*, f.nome AS funcionario, ${['email', 'whatsapp'].flatMap(c => ['pendente', 'enviado', 'falhou'].map(s => contagem(c, s))).join(', ')}
  FROM campanhas c JOIN funcionarios f ON f.id = c.funcionario_id LEFT JOIN campanha_envios e ON e.campanha_id = c.id LEFT JOIN novidades n ON n.id = e.novidade_id`;
export const recentes = () => q(`${BASE} GROUP BY c.id, f.nome ORDER BY c.id DESC LIMIT 20`);
export const porId = id => um(`${BASE} WHERE c.id = ? GROUP BY c.id, f.nome`, [id]);

const ENVIO = `SELECT e.id AS envio_id, e.status, e.enviado_em, n.nome, n.email, n.whatsapp, n.token, c.assunto, c.mensagem, c.cupom_codigo, c.link
  FROM campanha_envios e JOIN campanhas c ON c.id = e.campanha_id JOIN novidades n ON n.id = e.novidade_id`;
export const conversas = id => q(`${ENVIO} WHERE e.campanha_id = ? AND e.canal = 'whatsapp' AND ${RECEBE} ORDER BY e.status = 'enviado', n.nome, e.id LIMIT 500`, [id]);

/** Próximos e-mails da fila. Quem cancelou a inscrição depois da criação já não aparece. */
export const filaDeEmails = limite => q(`${ENVIO} WHERE e.canal = 'email' AND e.status = 'pendente' AND c.cancelada_em IS NULL AND ${RECEBE} ORDER BY e.id LIMIT ?`, [String(limite)]);

export const marcarEnvio = async (id, de, para) => (await q('UPDATE campanha_envios SET status = ?, enviado_em = IF(? = \'enviado\', UTC_TIMESTAMP(), NULL) WHERE id = ? AND status = ?', [para, para, id, de])).affectedRows === 1;
export const marcarConversa = (campanhaId, envioId) => q("UPDATE campanha_envios SET status = 'enviado', enviado_em = UTC_TIMESTAMP() WHERE id = ? AND campanha_id = ? AND canal = 'whatsapp'", [envioId, campanhaId]);
export const parar = id => q('UPDATE campanhas SET cancelada_em = UTC_TIMESTAMP() WHERE id = ? AND cancelada_em IS NULL', [id]);
export const repetirFalhas = id => q("UPDATE campanha_envios SET status = 'pendente' WHERE campanha_id = ? AND canal = 'email' AND status = 'falhou'", [id]);

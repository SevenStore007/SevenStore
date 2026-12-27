// Pedidos de "me avise quando chegar".
import { q, um } from '../config/db.js';

/** Repetir o pedido não cria outro aviso para a mesma pessoa e peça. */
export async function pedir({ produtoId, variacaoId, nome, email, whatsapp }) {
  const igual = await um(`SELECT id FROM avisos_estoque WHERE produto_id = ? AND variacao_id <=> ? AND email <=> ? AND whatsapp <=> ? AND chegou_em IS NULL`, [produtoId, variacaoId, email, whatsapp]);
  if (igual) return;
  await q('INSERT INTO avisos_estoque (produto_id, variacao_id, nome, email, whatsapp) VALUES (?, ?, ?, ?, ?)', [produtoId, variacaoId, nome, email, whatsapp]);
}

const BASE = `SELECT a.*, v.nome AS produto, v.slug, v.preco_final, t.nome AS tamanho, c.nome AS cor FROM avisos_estoque a JOIN vw_catalogo v ON v.id = a.produto_id
  LEFT JOIN produto_variacoes pv ON pv.id = a.variacao_id LEFT JOIN tamanhos t ON t.id = pv.tamanho_id LEFT JOIN cores c ON c.id = pv.cor_id`;

/** Avisos cuja peça já pode ser comprada: qualquer uma do produto, ou a combinação que a pessoa escolheu. */
export const prontos = (limite = 50) => q(`${BASE} WHERE a.chegou_em IS NULL AND a.tentativas < 5 AND v.fora_de_estoque = 0
  AND IF(a.variacao_id IS NULL, v.estoque_total > 0, pv.ativo = 1 AND pv.estoque > 0) ORDER BY a.id LIMIT ?`, [String(limite)]);
export const marcarChegada = async id => (await q('UPDATE avisos_estoque SET chegou_em = UTC_TIMESTAMP(), tentativas = tentativas + 1 WHERE id = ? AND chegou_em IS NULL', [id])).affectedRows === 1;
export const desfazerChegada = id => q('UPDATE avisos_estoque SET chegou_em = NULL WHERE id = ?', [id]);

export const esperando = () => q(`SELECT p.id, p.nome, t.nome AS tamanho, c.nome AS cor, COUNT(*) AS pessoas, MIN(a.criado_em) AS desde
  FROM avisos_estoque a JOIN produtos p ON p.id = a.produto_id AND p.excluido_em IS NULL LEFT JOIN produto_variacoes pv ON pv.id = a.variacao_id
  LEFT JOIN tamanhos t ON t.id = pv.tamanho_id LEFT JOIN cores c ON c.id = pv.cor_id
  WHERE a.chegou_em IS NULL GROUP BY p.id, p.nome, t.nome, c.nome ORDER BY pessoas DESC, p.nome LIMIT 200`);
const CONVERSA = 'a.chegou_em IS NOT NULL AND a.whatsapp IS NOT NULL';
export const conversas = () => q(`${BASE} WHERE ${CONVERSA} ORDER BY a.conversa_em IS NOT NULL, a.chegou_em DESC LIMIT 200`);
export const conversasPendentes = async () => (await um(`SELECT COUNT(*) AS n FROM avisos_estoque a JOIN vw_catalogo v ON v.id = a.produto_id WHERE ${CONVERSA} AND a.conversa_em IS NULL`)).n;
export const marcarConversa = id => q('UPDATE avisos_estoque SET conversa_em = UTC_TIMESTAMP() WHERE id = ? AND chegou_em IS NOT NULL', [id]);

/** LGPD: o contato só serve para esse aviso. Depois de 90 dias, sai. */
export const limparAntigos = () => q('DELETE FROM avisos_estoque WHERE chegou_em < UTC_TIMESTAMP() - INTERVAL 90 DAY');

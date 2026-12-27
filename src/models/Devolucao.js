import { q, um } from '../config/db.js';

export const STATUS = { solicitada: 'Solicitada', aprovada: 'Aprovada', concluida: 'Concluída', recusada: 'Recusada' };

export async function criar({ pedidoId, tipo, motivo, status = 'solicitada', funcionarioId = null }, itens) {
  const { insertId } = await q('INSERT INTO devolucoes (pedido_id, tipo, motivo, status, funcionario_id) VALUES (?, ?, ?, ?, ?)', [pedidoId, tipo, motivo, status, funcionarioId]);
  for (const i of itens) await q('INSERT INTO devolucao_itens (devolucao_id, pedido_item_id, quantidade) VALUES (?, ?, ?)', [insertId, i.itemId, i.quantidade]);
  return insertId;
}

export const travar = id => um('SELECT * FROM devolucoes WHERE id = ? FOR UPDATE', [id]);
export const itens = id => q(`SELECT d.*, i.nome, i.tamanho, i.cor, i.preco_unitario, i.variacao_id, i.produto_id
  FROM devolucao_itens d JOIN pedido_itens i ON i.id = d.pedido_item_id WHERE d.devolucao_id = ? ORDER BY d.id`, [id]);

export async function doPedido(pedidoId) {
  const lista = await q('SELECT d.*, f.nome AS funcionario FROM devolucoes d LEFT JOIN funcionarios f ON f.id = d.funcionario_id WHERE d.pedido_id = ? ORDER BY d.id DESC', [pedidoId]);
  return Promise.all(lista.map(async d => ({ ...d, itens: await itens(d.id) })));
}

/** Unidades de cada item que já estão em alguma devolução não recusada. */
export const comprometidas = pedidoId => q(`SELECT di.pedido_item_id AS id, SUM(di.quantidade) AS n FROM devolucao_itens di
  JOIN devolucoes d ON d.id = di.devolucao_id WHERE d.pedido_id = ? AND d.status <> 'recusada' GROUP BY di.pedido_item_id`, [pedidoId]);

export const resolver = (id, { status, resposta, reembolso = 0, funcionarioId }) => q(
  `UPDATE devolucoes SET status = ?, resposta = COALESCE(?, resposta), reembolso = ?, funcionario_id = ?, resolvido_em = IF(? IN ('concluida','recusada'), UTC_TIMESTAMP(), NULL) WHERE id = ?`,
  [status, resposta, reembolso, funcionarioId, status, id]);
export const definirTroca = (itemId, variacaoId) => q('UPDATE devolucao_itens SET nova_variacao_id = ? WHERE id = ?', [variacaoId, itemId]);

export const abertas = () => q(`SELECT d.*, p.codigo, p.nome AS cliente FROM devolucoes d JOIN pedidos p ON p.id = d.pedido_id
  ORDER BY FIELD(d.status, 'solicitada', 'aprovada', 'concluida', 'recusada'), d.id DESC LIMIT 200`);
export const pendentes = async () => (await um("SELECT COUNT(*) AS n FROM devolucoes WHERE status = 'solicitada'")).n;

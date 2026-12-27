import { q, um } from '../config/db.js';

export const doPedido = pedidoId => q('SELECT * FROM pagamentos WHERE pedido_id = ? ORDER BY id DESC', [pedidoId]);
export const porProvedor = (provedor, id) => um('SELECT * FROM pagamentos WHERE provedor = ? AND provedor_id = ?', [provedor, id]);

export const gravar = ({ pedidoId, provedor, provedorId, tipo, status, valor, dados = null }) => q(
  `INSERT INTO pagamentos (pedido_id, provedor, provedor_id, tipo, status, valor, dados) VALUES (?, ?, ?, ?, ?, ?, ?)
   ON DUPLICATE KEY UPDATE status = VALUES(status), valor = VALUES(valor), tipo = VALUES(tipo), dados = COALESCE(VALUES(dados), dados)`,
  [pedidoId, provedor, String(provedorId), tipo, status, valor, dados && JSON.stringify(dados)]);

export const FALTA_REEMBOLSO = 'Pedido pago e cancelado. Faça o reembolso ou, se já devolveu o dinheiro por fora, marque como resolvido.';
/** Total já devolvido: pelo provedor ou, nas vendas da equipe, o que foi anotado nas devoluções. */
export const devolvidoAoCliente = async pedidoId => (await um(`SELECT GREATEST(
    (SELECT COALESCE(SUM(reembolsado), 0) FROM pagamentos WHERE pedido_id = ?),
    (SELECT COALESCE(SUM(reembolso), 0) FROM devolucoes WHERE pedido_id = ?)) AS n`, [pedidoId, pedidoId])).n;

export const somarReembolso = (id, valor) => q('UPDATE pagamentos SET reembolsado = reembolsado + ? WHERE id = ?', [valor, id]);

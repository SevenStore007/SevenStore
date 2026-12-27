// Extrato de pontos, prêmios e trocas.
import { randomInt } from 'node:crypto';
import { paginar, q, um } from '../config/db.js';

export const saldo = async clienteId => (await um('SELECT CAST(COALESCE(SUM(pontos), 0) AS SIGNED) AS n FROM pontos_movimentos WHERE cliente_id = ?', [clienteId])).n;
export const extrato = (clienteId, limite = 60) => q(`SELECT m.*, p.codigo AS pedido FROM pontos_movimentos m LEFT JOIN pedidos p ON p.id = m.pedido_id
  WHERE m.cliente_id = ? ORDER BY m.id DESC LIMIT ?`, [clienteId, String(limite)]);
export const lancar = ({ clienteId, tipo, pontos, motivo = null, pedidoId = null, resgateId = null, funcionarioId = null }) => q(
  'INSERT INTO pontos_movimentos (cliente_id, tipo, pontos, motivo, pedido_id, resgate_id, funcionario_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [clienteId, tipo, pontos, motivo, pedidoId, resgateId, funcionarioId]);
export const lancadosNoPedido = async pedidoId => (await um('SELECT CAST(COALESCE(SUM(pontos), 0) AS SIGNED) AS n FROM pontos_movimentos WHERE pedido_id = ?', [pedidoId])).n;
/** Duas trocas ao mesmo tempo esperam uma pela outra: ninguém gasta os mesmos pontos duas vezes. */
export const travarCliente = clienteId => um('SELECT id, nome, email FROM clientes WHERE id = ? AND ativo = 1 FOR UPDATE', [clienteId]);

export const recompensas = () => q('SELECT * FROM recompensas WHERE ativo = 1 ORDER BY ordem, pontos, id');
export const travarRecompensa = id => um('SELECT * FROM recompensas WHERE id = ? FOR UPDATE', [id]);
export const mudarEstoque = (id, quanto) => q('UPDATE recompensas SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL', [quanto, id]);

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const novoCodigo = () => Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
export const criarCupom = async (d, clienteId) => (await q(`INSERT INTO cupons (codigo, tipo, valor, minimo, fim, limite_uso, cliente_id) VALUES (?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY, 1, ?)`,
  [`PONTOS-${novoCodigo()}`, d.cupom_tipo, d.cupom_valor, d.cupom_minimo, d.cupom_dias, clienteId])).insertId;
export const criarResgate = async d => (await q('INSERT INTO resgates (codigo, chave_envio, cliente_id, recompensa_id, nome, tipo, pontos, cupom_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  [novoCodigo(), d.chave, d.clienteId, d.recompensa.id, d.recompensa.nome, d.recompensa.tipo, d.recompensa.pontos, d.cupomId, d.recompensa.tipo === 'cupom' ? 'entregue' : 'pendente'])).insertId;

const RESGATE = `SELECT r.*, c.nome AS cliente, c.email, c.telefone, cp.codigo AS cupom, cp.usos AS cupom_usos, cp.fim AS cupom_fim, cp.tipo AS cupom_tipo, cp.valor AS cupom_valor, cp.minimo AS cupom_minimo, f.nome AS funcionario
  FROM resgates r JOIN clientes c ON c.id = r.cliente_id LEFT JOIN cupons cp ON cp.id = r.cupom_id LEFT JOIN funcionarios f ON f.id = r.funcionario_id`;
export const resgatePorId = id => um(`${RESGATE} WHERE r.id = ?`, [id]);
export const resgatePorChave = chave => um(`${RESGATE} WHERE r.chave_envio = ?`, [chave]);
export const travarResgate = id => um('SELECT * FROM resgates WHERE id = ? FOR UPDATE', [id]);
export const resgatesDoCliente = clienteId => q(`${RESGATE} WHERE r.cliente_id = ? ORDER BY r.id DESC LIMIT 60`, [clienteId]);
export const vezesQueTrocou = async (clienteId, recompensaId) => (await um("SELECT COUNT(*) AS n FROM resgates WHERE cliente_id = ? AND recompensa_id = ? AND status <> 'cancelado'", [clienteId, recompensaId])).n;
export const resolverResgate = (id, status, funcionarioId) => q('UPDATE resgates SET status = ?, funcionario_id = ?, resolvido_em = UTC_TIMESTAMP() WHERE id = ?', [status, funcionarioId, id]);
/** Só desliga um cupom que ainda não foi usado. */
export const cancelarCupom = async id => (await q('UPDATE cupons SET ativo = 0 WHERE id = ? AND usos = 0', [id])).affectedRows === 1;

export async function resgates({ pagina = 1 }) {
  const [linhas, { n }] = await Promise.all([
    q(`${RESGATE} ORDER BY r.status = 'pendente' DESC, r.id DESC LIMIT ? OFFSET ?`, paginar(pagina, 30)), um('SELECT COUNT(*) AS n FROM resgates')
  ]);
  return { linhas, total: n, paginas: Math.max(Math.ceil(n / 30), 1) };
}
export const brindesPendentes = async () => (await um("SELECT COUNT(*) AS n FROM resgates WHERE status = 'pendente'")).n;
export const resumo = () => um(`SELECT CAST(COALESCE(SUM(IF(tipo IN ('compra', 'estorno', 'ajuste'), pontos, 0)), 0) AS SIGNED) AS distribuidos, CAST(COALESCE(-SUM(IF(tipo IN ('troca', 'troca_cancelada'), pontos, 0)), 0) AS SIGNED) AS trocados,
  CAST(COALESCE(SUM(pontos), 0) AS SIGNED) AS em_aberto, COUNT(DISTINCT cliente_id) AS clientes FROM pontos_movimentos`);

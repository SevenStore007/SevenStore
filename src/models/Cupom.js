import { q, um } from '../config/db.js';

const normalizar = codigo => String(codigo || '').trim().toUpperCase().slice(0, 30);
/** Cupom com dono (trocado por pontos) só existe para a conta dele. */
export const porCodigo = (codigo, { travar = false, clienteId = null } = {}) => um(`SELECT * FROM cupons WHERE codigo = ? AND (cliente_id IS NULL OR cliente_id = ?) ${travar ? 'FOR UPDATE' : ''}`, [normalizar(codigo), clienteId]);
export const valendo = () => q(`SELECT codigo, tipo, valor FROM cupons WHERE cliente_id IS NULL AND ativo = 1 AND (inicio IS NULL OR inicio <= UTC_TIMESTAMP()) AND (fim IS NULL OR fim > UTC_TIMESTAMP())
  AND (limite_uso IS NULL OR usos < limite_uso) ORDER BY id DESC`);
export const usar = id => q('UPDATE cupons SET usos = usos + 1 WHERE id = ?', [id]);
export const devolver = id => q('UPDATE cupons SET usos = IF(usos > 0, usos - 1, 0) WHERE id = ?', [id]);

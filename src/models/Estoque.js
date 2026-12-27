import { em, paginar, q, transacao, um } from '../config/db.js';
import { ErroNegocio } from '../utils/erros.js';

export const TIPOS = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Ajuste', venda: 'Venda', cancelamento: 'Cancelamento', devolucao: 'Devolução' };

/**
 * Único caminho que altera o saldo. Trava a linha, impede saldo negativo e registra o histórico.
 * `quantidade` positiva entra, negativa sai.
 */
export const movimentar = ({ variacaoId, tipo, quantidade, motivo = null, pedidoId = null, funcionarioId = null }) => transacao(async () => {
  const v = await um('SELECT estoque FROM produto_variacoes WHERE id = ? FOR UPDATE', [variacaoId]);
  if (!v) throw new ErroNegocio('Variação não encontrada.');
  const saldo = v.estoque + quantidade;
  if (saldo < 0) {
    Object.assign(v, await um(`SELECT p.nome, t.nome AS tamanho, c.nome AS cor FROM produto_variacoes pv
      JOIN produtos p ON p.id = pv.produto_id JOIN tamanhos t ON t.id = pv.tamanho_id JOIN cores c ON c.id = pv.cor_id WHERE pv.id = ?`, [variacaoId]));
    throw new ErroNegocio(v.estoque === 0
      ? `${v.nome} (${v.tamanho}, ${v.cor}) esgotou.`
      : `Só há ${v.estoque} un. de ${v.nome} (${v.tamanho}, ${v.cor}).`, { status: 409 });
  }
  if (quantidade === 0) return saldo;
  await q('UPDATE produto_variacoes SET estoque = ? WHERE id = ?', [saldo, variacaoId]);
  await q('INSERT INTO estoque_movimentos (variacao_id, tipo, quantidade, saldo, motivo, pedido_id, funcionario_id) VALUES (?,?,?,?,?,?,?)',
    [variacaoId, tipo, quantidade, saldo, motivo, pedidoId, funcionarioId]);
  return saldo;
});

/** Ajuste informa o saldo contado; a diferença é calculada com a linha travada. */
export const ajustarPara = ({ variacaoId, saldo, motivo, funcionarioId }) => transacao(async () => {
  const v = await um('SELECT estoque FROM produto_variacoes WHERE id = ? FOR UPDATE', [variacaoId]);
  if (!v) throw new ErroNegocio('Variação não encontrada.');
  return movimentar({ variacaoId, tipo: 'ajuste', quantidade: saldo - v.estoque, motivo, funcionarioId });
});

const JUNCOES = `FROM produto_variacoes pv JOIN produtos p ON p.id = pv.produto_id AND p.excluido_em IS NULL
  JOIN tamanhos t ON t.id = pv.tamanho_id JOIN cores c ON c.id = pv.cor_id WHERE pv.ativo = 1`;

export async function listar({ busca = '', soBaixo = false, pagina = 1 }) {
  let onde = '';
  const valores = [];
  if (busca) { onde += ' AND p.nome LIKE ?'; valores.push(`%${busca.replace(/[\\%_]/g, '\\$&')}%`); }
  if (soBaixo) onde += ' AND pv.estoque <= pv.estoque_minimo';
  const [linhas, { n }] = await Promise.all([
    q(`SELECT pv.id, pv.estoque, pv.estoque_minimo, p.id AS produto_id, p.nome, p.ativo, t.nome AS tamanho, c.nome AS cor
      ${JUNCOES} ${onde} ORDER BY p.nome, p.id, t.ordem, c.ordem LIMIT ? OFFSET ?`, [...valores, ...paginar(pagina, 50)]),
    um(`SELECT COUNT(*) AS n ${JUNCOES} ${onde}`, valores)
  ]);
  return { linhas, total: n, paginas: Math.max(Math.ceil(n / 50), 1) };
}

export const baixos = limite => q(`SELECT pv.id, pv.estoque, pv.estoque_minimo, p.id AS produto_id, p.nome, t.nome AS tamanho, c.nome AS cor
  ${JUNCOES} AND pv.estoque <= pv.estoque_minimo ORDER BY pv.estoque, p.nome LIMIT ?`, [String(limite)]);
export const totalBaixos = async () => (await um(`SELECT COUNT(*) AS n ${JUNCOES} AND pv.estoque <= pv.estoque_minimo`)).n;

export async function historico({ tipo = '', variacao = null, pagina = 1 }) {
  const onde = ['1 = 1'], valores = [];
  if (Object.hasOwn(TIPOS, tipo)) { onde.push('m.tipo = ?'); valores.push(tipo); }
  if (variacao) { onde.push('m.variacao_id = ?'); valores.push(variacao); }
  const sql = onde.join(' AND ');
  const [linhas, { n }] = await Promise.all([
    q(`SELECT m.*, p.nome, t.nome AS tamanho, c.nome AS cor, f.nome AS funcionario, o.codigo AS pedido
      FROM estoque_movimentos m JOIN produto_variacoes pv ON pv.id = m.variacao_id JOIN produtos p ON p.id = pv.produto_id
      JOIN tamanhos t ON t.id = pv.tamanho_id JOIN cores c ON c.id = pv.cor_id
      LEFT JOIN funcionarios f ON f.id = m.funcionario_id LEFT JOIN pedidos o ON o.id = m.pedido_id
      WHERE ${sql} ORDER BY m.id DESC LIMIT ? OFFSET ?`, [...valores, ...paginar(pagina, 50)]),
    um(`SELECT COUNT(*) AS n FROM estoque_movimentos m WHERE ${sql}`, valores)
  ]);
  return { linhas, total: n, paginas: Math.max(Math.ceil(n / 50), 1) };
}

/** Trava as variações sempre na mesma ordem, para duas compras simultâneas não se bloquearem, e devolve o saldo atual. */
export const travar = ids => q(`SELECT id, estoque FROM produto_variacoes WHERE id IN (${em(ids)}) ORDER BY id FOR UPDATE`, ids);

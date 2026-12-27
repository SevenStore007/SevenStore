import { paginar, q, um } from '../config/db.js';

export const gravar = ({ funcionarioId, nome, acao, entidade, entidadeId, antes, depois, ip }) => q(
  'INSERT INTO auditoria (funcionario_id, funcionario_nome, acao, entidade, entidade_id, antes, depois, ip) VALUES (?,?,?,?,?,?,?,?)',
  [funcionarioId, nome, acao, entidade, entidadeId === undefined || entidadeId === null ? null : String(entidadeId), antes ? JSON.stringify(antes) : null, depois ? JSON.stringify(depois) : null, ip]);

export const entidades = async () => (await q('SELECT DISTINCT entidade FROM auditoria ORDER BY entidade')).map(l => l.entidade);

export async function listar({ funcionario = null, entidade = '', de = null, ate = null, pagina = 1 }) {
  const onde = ['1 = 1'], valores = [];
  if (funcionario) { onde.push('funcionario_id = ?'); valores.push(funcionario); }
  if (entidade) { onde.push('entidade = ?'); valores.push(entidade); }
  if (de) { onde.push('criado_em >= ?'); valores.push(de); }
  if (ate) { onde.push('criado_em < ?'); valores.push(ate); }
  const sql = onde.join(' AND ');
  const [linhas, { n }] = await Promise.all([
    q(`SELECT * FROM auditoria WHERE ${sql} ORDER BY id DESC LIMIT ? OFFSET ?`, [...valores, ...paginar(pagina, 50)]),
    um(`SELECT COUNT(*) AS n FROM auditoria WHERE ${sql}`, valores)
  ]);
  return { linhas, total: n, paginas: Math.max(Math.ceil(n / 50), 1) };
}

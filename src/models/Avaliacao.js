import { paginar, q, um } from '../config/db.js';

// Do nome da pessoa, o site mostra só o primeiro.
const PUBLICA = `SELECT a.id, a.nota, a.texto, a.resposta, a.criado_em, SUBSTRING_INDEX(c.nome, ' ', 1) AS autor, p.nome AS produto, p.slug,
    (p.ativo = 1 AND p.excluido_em IS NULL) AS produto_no_ar
  FROM avaliacoes a JOIN clientes c ON c.id = a.cliente_id JOIN produtos p ON p.id = a.produto_id WHERE a.status = 'aprovada'`;

export async function publicas(pagina = 1) {
  const [avaliacoes, resumo] = await Promise.all([
    q(`${PUBLICA} ORDER BY a.id DESC LIMIT ? OFFSET ?`, paginar(pagina, 20)),
    um("SELECT COUNT(*) AS total, ROUND(AVG(nota), 1) AS media FROM avaliacoes WHERE status = 'aprovada'")
  ]);
  return { avaliacoes, total: resumo.total, media: resumo.media === null ? null : Number(resumo.media), paginas: Math.max(Math.ceil(resumo.total / 20), 1) };
}
export const recentes = limite => q(`${PUBLICA} ORDER BY a.id DESC LIMIT ?`, [String(limite)]);
export const doProduto = produtoId => q(`${PUBLICA} AND a.produto_id = ? ORDER BY a.id DESC LIMIT 20`, [produtoId]);

/** Itens entregues ao cliente que ele ainda não avaliou. */
export const pendentesDoCliente = clienteId => q(`SELECT DISTINCT i.pedido_id, i.produto_id, i.nome, o.codigo FROM pedido_itens i JOIN pedidos o ON o.id = i.pedido_id
  WHERE o.cliente_id = ? AND o.status = 'entregue' AND NOT EXISTS (SELECT 1 FROM avaliacoes a WHERE a.pedido_id = i.pedido_id AND a.produto_id = i.produto_id)
  ORDER BY i.pedido_id DESC`, [clienteId]);

export const criar = ({ pedidoId, produtoId, clienteId, nota, texto }) => q('INSERT INTO avaliacoes (pedido_id, produto_id, cliente_id, nota, texto) VALUES (?, ?, ?, ?, ?)', [pedidoId, produtoId, clienteId, nota, texto]);

export const paraModerar = () => q(`SELECT a.*, c.nome AS cliente, p.nome AS produto, o.codigo FROM avaliacoes a JOIN clientes c ON c.id = a.cliente_id
  JOIN produtos p ON p.id = a.produto_id JOIN pedidos o ON o.id = a.pedido_id ORDER BY FIELD(a.status, 'pendente', 'aprovada', 'recusada'), a.id DESC LIMIT 200`);
export const porId = id => um('SELECT * FROM avaliacoes WHERE id = ?', [id]);
export const moderar = (id, { status, resposta }) => q('UPDATE avaliacoes SET status = ?, resposta = ? WHERE id = ?', [status, resposta, id]);
export const pendentes = async () => (await um("SELECT COUNT(*) AS n FROM avaliacoes WHERE status = 'pendente'")).n;

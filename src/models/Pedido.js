import { randomInt } from 'node:crypto';
import { em, paginar, q, um } from '../config/db.js';
import { fotoDaCor } from './Produto.js';
import { tokenAleatorio } from '../utils/cripto.js';

/** Para onde cada status pode ir. O painel e o serviço de pedidos só aceitam estas mudanças. */
export const TRANSICOES = {
  aguardando_pagamento: ['pago', 'cancelado'],
  pago: ['em_separacao', 'enviado', 'entregue', 'cancelado'],
  em_separacao: ['enviado', 'entregue', 'cancelado'],
  enviado: ['entregue', 'devolvido'],
  entregue: ['devolvido'],
  cancelado: [],
  devolvido: []
};

// Sem 0/O e 1/I, que confundem ao ditar o código.
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const gerarCodigo = () => Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join('');

const CAMPOS = ['chave_envio', 'origem', 'status', 'cliente_id', 'funcionario_id', 'nome', 'email', 'telefone', 'cep', 'rua', 'numero', 'complemento',
  'bairro', 'cidade', 'uf', 'pontos_cada', 'pontos_ganha', 'subtotal', 'desconto_cupom', 'desconto_pix', 'desconto_manual', 'frete', 'total', 'cupom_id', 'cupom_codigo',
  'forma_pagamento', 'frete_servico', 'frete_servico_id', 'frete_prazo', 'entrega_propria', 'observacao', 'reservado_ate', 'pago_em'];

export async function inserir(dados, itens) {
  const campos = CAMPOS.filter(c => dados[c] !== undefined);
  const { insertId } = await q(`INSERT INTO pedidos (codigo, token_acesso, ${campos.join(', ')}) VALUES (?, ?, ${em(campos)})`,
    [gerarCodigo(), tokenAleatorio(), ...campos.map(c => dados[c])]);
  for (const i of itens) {
    await q(`INSERT INTO pedido_itens (pedido_id, produto_id, variacao_id, nome, tamanho, cor, preco_unitario, custo_unitario, quantidade)
      SELECT ?, p.id, ?, p.nome, ?, ?, ?, p.custo, ? FROM produtos p WHERE p.id = ?`,
    [insertId, i.variacao_id, i.tamanho, i.cor, i.preco_final, i.quantidade, i.produto_id]);
  }
  return porId(insertId);
}

export const porId = id => um('SELECT * FROM pedidos WHERE id = ?', [id]);
export const travarPorId = id => um('SELECT * FROM pedidos WHERE id = ? FOR UPDATE', [id]);
export const porCodigo = codigo => um('SELECT * FROM pedidos WHERE codigo = ?', [codigo]);
export const porChaveEnvio = chave => um('SELECT * FROM pedidos WHERE chave_envio = ?', [chave]);
export const itens = pedidoId => q(`SELECT i.*, p.slug, p.ativo AS produto_ativo, p.excluido_em,
    COALESCE(${fotoDaCor('i.produto_id', 'pv.cor_id')}, (SELECT arquivo FROM produto_imagens WHERE produto_id = i.produto_id ORDER BY ordem, id LIMIT 1)) AS imagem
  FROM pedido_itens i JOIN produtos p ON p.id = i.produto_id JOIN produto_variacoes pv ON pv.id = i.variacao_id WHERE i.pedido_id = ? ORDER BY i.id`, [pedidoId]);
/** Peso e medidas de cada peça vendida, para montar o pacote. */
export const medidas = pedidoId => q(`SELECT i.nome, i.quantidade, i.preco_unitario, p.peso_g, p.altura_cm, p.largura_cm, p.comprimento_cm
  FROM pedido_itens i JOIN produtos p ON p.id = i.produto_id WHERE i.pedido_id = ? ORDER BY i.id`, [pedidoId]);
export const historico = pedidoId => q('SELECT * FROM pedido_historico WHERE pedido_id = ? ORDER BY id', [pedidoId]);
export const registrar = (pedidoId, status, autor, nota = null) =>
  q('INSERT INTO pedido_historico (pedido_id, status, autor, nota) VALUES (?, ?, ?, ?)', [pedidoId, status, autor, nota]);

export async function atualizar(id, dados) {
  const permitidos = ['status', 'rastreio', 'alerta', 'reservado_ate', 'pago_em', 'forma_pagamento'];
  const campos = permitidos.filter(c => dados[c] !== undefined);
  if (campos.length) await q(`UPDATE pedidos SET ${campos.map(c => `${c} = ?`).join(', ')} WHERE id = ?`, [...campos.map(c => dados[c]), id]);
}
/** Troca a etiqueta só se ela ainda for a esperada: outra pessoa pode ter mexido no pedido ao mesmo tempo. */
export const trocarEtiqueta = async (id, de, para) => (await q('UPDATE pedidos SET melhor_envio_id = ? WHERE id = ? AND melhor_envio_id <=> ?', [para, id, de])).affectedRows === 1;
export const marcarReposto = (itemId, quantidade) => q('UPDATE pedido_itens SET em_estoque = em_estoque + ? WHERE id = ?', [quantidade, itemId]);

/** LGPD: apaga os dados de quem comprou sem conta. Os valores ficam, por exigência fiscal. */
export const anonimizar = async id => (await q(`UPDATE pedidos SET nome = 'Cliente removido', email = NULL, telefone = NULL, cep = NULL, rua = NULL, numero = NULL, complemento = NULL, bairro = NULL, observacao = NULL
  WHERE id = ? AND cliente_id IS NULL AND status IN ('entregue', 'cancelado', 'devolvido')`, [id])).affectedRows === 1;

export const vincular = async (id, clienteId) => (await q("UPDATE pedidos SET cliente_id = ? WHERE id = ? AND cliente_id IS NULL AND origem = 'site'", [clienteId, id])).affectedRows === 1;

// O que a própria pessoa fez (criar e cancelar o pedido) não vira aviso para ela.
const AVISOS = "FROM pedido_historico h JOIN pedidos p ON p.id = h.pedido_id WHERE p.cliente_id = ? AND h.autor NOT IN ('Site', 'Cliente')";
export const avisos = clienteId => q(`SELECT h.id, h.status, h.nota, h.autor, h.criado_em, p.codigo, p.rastreio ${AVISOS} ORDER BY h.id DESC LIMIT 60`, [clienteId]);
export const avisosNovos = async clienteId => (await um(`SELECT COUNT(*) AS n ${AVISOS} AND h.id > (SELECT avisos_vistos_ate FROM clientes WHERE id = p.cliente_id)`, [clienteId])).n;

export const vencidos = () => q(`SELECT id FROM pedidos WHERE status = 'aguardando_pagamento' AND reservado_ate IS NOT NULL AND reservado_ate < UTC_TIMESTAMP() LIMIT 100`);

export const doCliente = clienteId => q(`SELECT p.*, (SELECT SUM(quantidade) FROM pedido_itens WHERE pedido_id = p.id) AS pecas
  FROM pedidos p WHERE cliente_id = ? ORDER BY id DESC LIMIT 200`, [clienteId]);

export async function listar({ busca = '', status = '', origem = '', de = null, ate = null, pagina = 1 }) {
  const onde = ['1 = 1'], valores = [];
  if (busca) {
    const t = `%${busca.replace(/[\\%_]/g, '\\$&')}%`;
    onde.push('(p.codigo LIKE ? OR p.nome LIKE ? OR p.email LIKE ? OR p.telefone LIKE ?)');
    valores.push(t, t, t, t);
  }
  if (status) { onde.push('p.status = ?'); valores.push(status); }
  if (origem) { onde.push('p.origem = ?'); valores.push(origem); }
  if (de) { onde.push('p.criado_em >= ?'); valores.push(de); }
  if (ate) { onde.push('p.criado_em < ?'); valores.push(ate); }
  const sql = onde.join(' AND ');
  const [pedidos, { n }] = await Promise.all([
    q(`SELECT p.*, f.nome AS funcionario, (SELECT SUM(quantidade) FROM pedido_itens WHERE pedido_id = p.id) AS pecas
      FROM pedidos p LEFT JOIN funcionarios f ON f.id = p.funcionario_id WHERE ${sql} ORDER BY p.id DESC LIMIT ? OFFSET ?`, [...valores, ...paginar(pagina, 30)]),
    um(`SELECT COUNT(*) AS n FROM pedidos p WHERE ${sql}`, valores)
  ]);
  return { pedidos, total: n, paginas: Math.max(Math.ceil(n / 30), 1) };
}

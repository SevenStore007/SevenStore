import { paginar, q, transacao, um } from '../config/db.js';

export const porId = id => um('SELECT * FROM clientes WHERE id = ? AND ativo = 1', [id]);
export const porEmail = email => um('SELECT * FROM clientes WHERE email = ? AND ativo = 1', [email]);

export async function criar({ nome, email, telefone, senhaHash, termosVersao }) {
  const { insertId } = await q('INSERT INTO clientes (nome, email, telefone, senha_hash, aceite_politica_em, termos_versao, avisos_vistos_ate) SELECT ?, ?, ?, ?, UTC_TIMESTAMP(), ?, COALESCE(MAX(id), 0) FROM pedido_historico', [nome, email, telefone, senhaHash, termosVersao]);
  return insertId;
}
export const aceitarTermos = (id, versao) => q('UPDATE clientes SET aceite_politica_em = UTC_TIMESTAMP(), termos_versao = ? WHERE id = ?', [versao, id]);
export const atualizar = (id, { nome, telefone }) => q('UPDATE clientes SET nome = ?, telefone = ? WHERE id = ?', [nome, telefone, id]);
export const definirSenha = (id, hash) => q('UPDATE clientes SET senha_hash = ? WHERE id = ?', [hash, id]);

export const marcarAvisosVistos = (id, ate) => q('UPDATE clientes SET avisos_vistos_ate = GREATEST(avisos_vistos_ate, ?) WHERE id = ?', [ate, id]);

export const confirmarEmail = id => q('UPDATE clientes SET email_confirmado_em = COALESCE(email_confirmado_em, UTC_TIMESTAMP()) WHERE id = ?', [id]);
/** Conta de quem provou ser dono do e-mail. Só ela recebe o que está ligado apenas ao endereço. */
export const porEmailConfirmado = email => um('SELECT * FROM clientes WHERE email = ? AND ativo = 1 AND email_confirmado_em IS NOT NULL', [email]);

export const enderecos = clienteId => q('SELECT * FROM enderecos WHERE cliente_id = ? ORDER BY principal DESC, id', [clienteId]);
export const endereco = (clienteId, id) => um('SELECT * FROM enderecos WHERE id = ? AND cliente_id = ?', [id, clienteId]);

export const salvarEndereco = (clienteId, d, id = null) => transacao(async () => {
  const outros = await q('SELECT id FROM enderecos WHERE cliente_id = ? AND id <> ? FOR UPDATE', [clienteId, id || 0]);
  const principal = d.principal || !outros.length ? 1 : 0;
  if (principal) await q('UPDATE enderecos SET principal = 0 WHERE cliente_id = ?', [clienteId]);
  const valores = [d.apelido, d.cep, d.rua, d.numero, d.complemento, d.bairro, d.cidade, d.uf, principal];
  if (id) await q('UPDATE enderecos SET apelido=?, cep=?, rua=?, numero=?, complemento=?, bairro=?, cidade=?, uf=?, principal=? WHERE id=? AND cliente_id=?', [...valores, id, clienteId]);
  else await q('INSERT INTO enderecos (apelido, cep, rua, numero, complemento, bairro, cidade, uf, principal, cliente_id) VALUES (?,?,?,?,?,?,?,?,?,?)', [...valores, clienteId]);
});
export const removerEndereco = (clienteId, id) => q('DELETE FROM enderecos WHERE id = ? AND cliente_id = ?', [id, clienteId]);

/** Tudo o que a loja guarda sobre a pessoa (LGPD, art. 18). */
export async function exportar(id) {
  const cliente = await um('SELECT nome, email, email_confirmado_em, telefone, aceite_politica_em, termos_versao, criado_em FROM clientes WHERE id = ?', [id]);
  const confirmado = cliente.email_confirmado_em ? cliente.email : null;
  const [enderecosCliente, pedidos, itens, avaliacoes, novidades, mensagens, pontos, trocas, avisosDeEstoque] = await Promise.all([
    q('SELECT apelido, cep, rua, numero, complemento, bairro, cidade, uf FROM enderecos WHERE cliente_id = ?', [id]),
    q(`SELECT codigo, status, nome, email, telefone, cep, rua, numero, complemento, bairro, cidade, uf, subtotal, desconto_cupom, desconto_pix, frete, total, forma_pagamento, criado_em
      FROM pedidos WHERE cliente_id = ?`, [id]),
    q('SELECT p.codigo, i.nome, i.tamanho, i.cor, i.quantidade, i.preco_unitario FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id WHERE p.cliente_id = ?', [id]),
    q('SELECT a.nota, a.texto, a.criado_em, p.nome AS produto FROM avaliacoes a JOIN produtos p ON p.id = a.produto_id WHERE a.cliente_id = ?', [id]),
    q('SELECT nome, whatsapp, email, consentimento_em, cancelado_em FROM novidades WHERE email = ?', [confirmado]),
    q('SELECT assunto, mensagem, telefone, criado_em FROM mensagens WHERE email = ?', [confirmado]),
    q('SELECT tipo, pontos, motivo, criado_em FROM pontos_movimentos WHERE cliente_id = ? ORDER BY id', [id]),
    q('SELECT codigo, nome, tipo, pontos, status, criado_em FROM resgates WHERE cliente_id = ? ORDER BY id', [id]),
    q('SELECT p.nome AS produto, a.nome, a.email, a.whatsapp, a.criado_em, a.chegou_em FROM avisos_estoque a JOIN produtos p ON p.id = a.produto_id WHERE a.email = ?', [confirmado])
  ]);
  return { cadastro: cliente, enderecos: enderecosCliente, pedidos: pedidos.map(p => ({ ...p, itens: itens.filter(i => i.codigo === p.codigo) })), avaliacoes, novidades, mensagens, pontos, trocas, avisos_de_estoque: avisosDeEstoque, observacao: 'Valores em centavos.' };
}

/**
 * Apaga os dados pessoais e mantém os pedidos sem identificação, porque a loja precisa dos valores para obrigações
 * fiscais e contábeis. Pedidos em andamento impedem a exclusão: sem endereço não há como entregar.
 * O que está ligado só ao e-mail sai quando o dono confirmou o endereço ou quando a equipe atende ao pedido dele.
 */
export const anonimizar = (id, { pelaEquipe = false } = {}) => transacao(async () => {
  const cliente = await um('SELECT email, email_confirmado_em FROM clientes WHERE id = ? AND anonimizado_em IS NULL FOR UPDATE', [id]);
  if (!cliente) return false;
  const emAndamento = await um("SELECT COUNT(*) AS n FROM pedidos WHERE cliente_id = ? AND status IN ('aguardando_pagamento','pago','em_separacao','enviado')", [id]);
  if (emAndamento.n) return false;
  await q('DELETE FROM enderecos WHERE cliente_id = ?', [id]);
  if (pelaEquipe || cliente.email_confirmado_em) {
    await q('DELETE FROM novidades WHERE email = ?', [cliente.email]);
    await q('DELETE FROM mensagens WHERE email = ?', [cliente.email]);
    await q('DELETE FROM avisos_estoque WHERE email = ?', [cliente.email]);
  }
  await q('UPDATE cupons SET ativo = 0 WHERE cliente_id = ?', [id]);
  await q("UPDATE resgates SET status = 'cancelado' WHERE cliente_id = ? AND status = 'pendente'", [id]);
  await q("DELETE FROM tokens WHERE tipo IN ('senha_cliente', 'confirmar_email') AND usuario_id = ?", [id]);
  await q("DELETE FROM sessoes WHERE area = 'loja' AND usuario_id = ?", [id]);
  await q(`UPDATE pedidos SET nome = 'Cliente removido', email = NULL, telefone = NULL, cep = NULL, rua = NULL, numero = NULL, complemento = NULL, bairro = NULL, observacao = NULL WHERE cliente_id = ?`, [id]);
  await q(`UPDATE clientes SET nome = 'Cliente removido', email = CONCAT('removido-', id, '@invalid'), telefone = NULL, senha_hash = NULL, ativo = 0, anonimizado_em = UTC_TIMESTAMP() WHERE id = ?`, [id]);
  return true;
});

export async function listar({ busca = '', pagina = 1 }) {
  const t = `%${busca.replace(/[\\%_]/g, '\\$&')}%`;
  const onde = 'c.anonimizado_em IS NULL AND (c.nome LIKE ? OR c.email LIKE ? OR c.telefone LIKE ?)';
  const [clientes, { n }] = await Promise.all([
    q(`SELECT c.id, c.nome, c.email, c.telefone, c.criado_em, COUNT(p.id) AS pedidos,
        COALESCE(SUM(IF(p.status IN ('pago','em_separacao','enviado','entregue'), p.total, 0)), 0) AS total
      FROM clientes c LEFT JOIN pedidos p ON p.cliente_id = c.id WHERE ${onde} GROUP BY c.id ORDER BY c.id DESC LIMIT ? OFFSET ?`, [t, t, t, ...paginar(pagina, 30)]),
    um(`SELECT COUNT(*) AS n FROM clientes c WHERE ${onde}`, [t, t, t])
  ]);
  return { clientes, total: n, paginas: Math.max(Math.ceil(n / 30), 1) };
}

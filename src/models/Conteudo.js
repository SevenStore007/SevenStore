// Banners, mensagens do contato e inscritos nas novidades.
import { paginar, q, um } from '../config/db.js';
import { tokenAleatorio } from '../utils/cripto.js';

export const bannersAtivos = () => q(`SELECT * FROM banners WHERE ativo = 1 AND imagem IS NOT NULL
  AND (inicio IS NULL OR inicio <= UTC_TIMESTAMP()) AND (fim IS NULL OR fim > UTC_TIMESTAMP()) ORDER BY ordem, id LIMIT 3`);

export const criarMensagem = m => q('INSERT INTO mensagens (nome, email, telefone, assunto, mensagem) VALUES (?, ?, ?, ?, ?)', [m.nome, m.email, m.telefone, m.assunto, m.mensagem]);
export async function mensagens({ pagina = 1 }) {
  const [linhas, { n }] = await Promise.all([
    q('SELECT * FROM mensagens ORDER BY lida, id DESC LIMIT ? OFFSET ?', paginar(pagina, 30)),
    um('SELECT COUNT(*) AS n FROM mensagens')
  ]);
  return { linhas, total: n, paginas: Math.max(Math.ceil(n / 30), 1) };
}
export const todasMensagens = () => q('SELECT * FROM mensagens ORDER BY id DESC');
export const marcarLida = (id, lida) => q('UPDATE mensagens SET lida = ? WHERE id = ?', [lida ? 1 : 0, id]);
export const excluirMensagem = id => q('DELETE FROM mensagens WHERE id = ?', [id]);
export const naoLidas = async () => (await um('SELECT COUNT(*) AS n FROM mensagens WHERE lida = 0')).n;

/** Quem já estava inscrito só tem o consentimento renovado; a resposta ao visitante é a mesma nos dois casos. */
export const inscrever = ({ nome, whatsapp, email }) => q(`INSERT INTO novidades (nome, whatsapp, email, token, consentimento_em) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())
  ON DUPLICATE KEY UPDATE nome = VALUES(nome), whatsapp = COALESCE(VALUES(whatsapp), whatsapp), consentimento_em = UTC_TIMESTAMP(), cancelado_em = NULL`, [nome, whatsapp, email, tokenAleatorio()]);
export const cancelarInscricao = async token => (await q('UPDATE novidades SET cancelado_em = UTC_TIMESTAMP() WHERE token = ? AND cancelado_em IS NULL', [String(token)])).affectedRows > 0;
export async function inscritos({ pagina = 1 }) {
  const [linhas, { n }] = await Promise.all([
    q('SELECT * FROM novidades WHERE cancelado_em IS NULL ORDER BY id DESC LIMIT ? OFFSET ?', paginar(pagina, 50)),
    um('SELECT COUNT(*) AS n FROM novidades WHERE cancelado_em IS NULL')
  ]);
  return { linhas, total: n, paginas: Math.max(Math.ceil(n / 50), 1) };
}
export const publico = () => um('SELECT COUNT(*) AS email, COUNT(whatsapp) AS whatsapp FROM novidades WHERE cancelado_em IS NULL');
export const todosInscritos = () => q('SELECT * FROM novidades WHERE cancelado_em IS NULL ORDER BY id DESC');

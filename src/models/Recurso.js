// Operações comuns aos cadastros simples do painel. Tabelas e colunas vêm da definição de cada recurso no código,
// nunca da requisição.
import { em, q, transacao, um } from '../config/db.js';

export const porId = (r, id) => um(`SELECT * FROM ${r.tabela} WHERE id = ?`, [id]);

export async function inserir(r, dados) {
  const colunas = Object.keys(dados);
  const { insertId } = await q(`INSERT INTO ${r.tabela} (${colunas.join(', ')}) VALUES (${em(colunas)})`, Object.values(dados));
  return insertId;
}
export const atualizar = (r, id, dados) => q(`UPDATE ${r.tabela} SET ${Object.keys(dados).map(c => `${c} = ?`).join(', ')} WHERE id = ?`, [...Object.values(dados), id]);
export const excluir = (r, id) => q(`DELETE FROM ${r.tabela} WHERE id = ?`, [id]);

/** Troca de lugar com o vizinho e renumera, para a ordem nunca ficar com empates. */
export const mover = (r, item, direcao) => transacao(async () => {
  const irmaos = await q(`SELECT id FROM ${r.tabela} ${r.grupo ? `WHERE ${r.grupo} <=> ?` : ''} ORDER BY ordem, id FOR UPDATE`, r.grupo ? [item[r.grupo]] : []);
  const de = irmaos.findIndex(i => i.id === item.id), para = de + direcao;
  if (de < 0 || para < 0 || para >= irmaos.length) return;
  [irmaos[de], irmaos[para]] = [irmaos[para], irmaos[de]];
  for (const [i, { id }] of irmaos.entries()) await q(`UPDATE ${r.tabela} SET ordem = ? WHERE id = ?`, [i + 1, id]);
});
export const proximaOrdem = async r => (await um(`SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM ${r.tabela}`)).n;

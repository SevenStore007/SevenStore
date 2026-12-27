import { AsyncLocalStorage } from 'node:async_hooks';
import mysql from 'mysql2/promise';
import { log } from '../utils/log.js';
import { env } from './env.js';

export const pool = mysql.createPool({
  ...env.db,
  // Em funções há várias cópias do site, então cada uma usa poucas conexões e devolve logo.
  ...(env.vercel ? { connectionLimit: 5, maxIdle: 1, idleTimeout: 20_000 } : { connectionLimit: 10 }),
  connectTimeout: 10_000,
  charset: 'utf8mb4_0900_ai_ci',
  timezone: 'Z',
  // Somas chegam como número. O dinheiro está em centavos inteiros, então não há perda de precisão.
  decimalNumbers: true,
  dateStrings: ['DATE'],
  multipleStatements: false
});
// READ COMMITTED: depois de esperar uma trava, a leitura seguinte vê o que a outra transação gravou, no MySQL e no TiDB.
pool.on('connection', c => c.query(`SET time_zone = '+00:00', transaction_isolation = 'READ-COMMITTED',
  sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,ONLY_FULL_GROUP_BY'`));

const PARADA = 15_000;
/** Uma conexão que ficou parada pode ter sido fechada do outro lado: confere antes de usar. */
async function pegarConexao() {
  for (;;) {
    const c = await pool.getConnection();
    if (Date.now() - (c.connection.usadaEm ?? Date.now()) < PARADA) return c;
    let prazo;
    try {
      await Promise.race([c.ping(), new Promise((_, falha) => { prazo = setTimeout(() => falha(new Error('sem resposta')), 2000); })]);
      return c;
    } catch { c.destroy(); } finally { clearTimeout(prazo); }
  }
}
function devolver(c) {
  c.connection.usadaEm = Date.now();
  c.release();
}

const contexto = new AsyncLocalStorage();

const FIM_LIMITE = /LIMIT \?( OFFSET \?)?\s*$/;
/** MySQL e TiDB discordam sobre o tipo aceito em LIMIT. Aqui ele vira número inteiro conferido, a única parte escrita direto no SQL. */
function comLimite(sql, params) {
  const achou = sql.match(FIM_LIMITE);
  if (!achou) return [sql, params];
  const quantos = achou[1] ? 2 : 1, [limite, pular = 0] = params.slice(-quantos).map(Number);
  if (![limite, pular].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Limite de consulta inválido.');
  return [sql.replace(FIM_LIMITE, `LIMIT ${limite} OFFSET ${pular}`), params.slice(0, -quantos)];
}

/** Toda consulta passa por aqui como prepared statement: valores nunca são concatenados no SQL. */
export async function q(comando, valores = []) {
  const [sql, params] = comLimite(comando, valores);
  const daTransacao = contexto.getStore()?.conexao, c = daTransacao || await pegarConexao();
  try {
    const [linhas] = await c.execute(sql, params.map(v => v === undefined ? null : v));
    return linhas;
  } finally {
    if (!daTransacao) devolver(c);
  }
}

export const um = async (sql, params) => (await q(sql, params))[0] || null;

// Transação desfeita pelo banco por disputa com outra: 1213 no MySQL; os demais são do TiDB.
const REFAZER = new Set([1213, 8002, 8022, 8028, 9007]);

async function tentar(fn) {
  const conexao = await pegarConexao();
  const estado = { conexao, depois: [] };
  try {
    await conexao.beginTransaction();
    const resultado = await contexto.run(estado, fn);
    await conexao.commit();
    return { resultado, depois: estado.depois };
  } catch (erro) {
    await conexao.rollback();
    throw erro;
  } finally {
    devolver(conexao);
  }
}

/**
 * Executa fn em uma transação. As chamadas a q() dentro dela usam a mesma conexão. Aninhadas aproveitam a de fora.
 * Quando duas transações travam uma à outra, o MySQL desfaz uma delas inteira: ela é refeita aqui, sem erro para a pessoa.
 */
export async function transacao(fn) {
  if (contexto.getStore()) return fn();
  for (let vez = 1; ; vez++) {
    try {
      const { resultado, depois } = await tentar(fn);
      for (const acao of depois) await executarDepois(acao);
      return resultado;
    } catch (erro) {
      if (!REFAZER.has(erro.errno) || vez === 3) throw erro;
    }
  }
}

const executarDepois = acao => Promise.resolve().then(acao).catch(erro => log.error({ erro: erro.message }, 'Falha em tarefa depois da transação'));
/** Roda a ação só depois que a transação atual for gravada (ou na hora, fora de transação). Se ela for desfeita, a ação não roda. */
export async function depoisDeGravar(acao) {
  const estado = contexto.getStore();
  if (estado) estado.depois.push(acao);
  else await executarDepois(acao);
}

/** Marcadores para IN (...): em(['a','b']) === '?,?' */
export const em = lista => lista.map(() => '?').join(',');

/** LIMIT/OFFSET preparados do MySQL 8 exigem texto numérico. */
export const paginar = (pagina, porPagina) => [String(porPagina), String((pagina - 1) * porPagina)];

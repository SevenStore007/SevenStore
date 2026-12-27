// Rotinas da loja. No servidor próprio, rodam por relógio. Em funções (Vercel), rodam junto com as visitas e uma vez
// por dia pelo agendador, porque lá não existe um processo sempre ligado.
import { q } from '../config/db.js';
import * as AvisoEstoque from '../models/AvisoEstoque.js';
import * as Sessao from '../models/Sessao.js';
import { log } from '../utils/log.js';
import { segundoPlano } from '../utils/segundoPlano.js';
import { enviarFila, POR_VEZ } from './campanhas.js';
import { limparLimites } from './limitesNoBanco.js';
import { cancelarVencidos } from './pedidos.js';
import { avisarReposicao } from './reposicao.js';

const seguro = (nome, fn) => async () => {
  try { await fn(); } catch (erro) { log.error({ erro: erro.message }, `Tarefa ${nome} falhou`); }
};

const pedidos = seguro('cancelar vencidos', async () => {
  const n = await cancelarVencidos();
  if (n) log.info({ pedidos: n }, 'Pedidos vencidos cancelados');
});
const novidades = seguro('enviar novidades', enviarFila);
const reposicao = seguro('avisar reposição', avisarReposicao);
const limpeza = seguro('limpeza', async () => { await Sessao.limparVencidas(); await AvisoEstoque.limparAntigos(); await limparLimites(); });

export function iniciarTarefas() {
  for (const [fn, ms] of [[pedidos, 60_000], [novidades, 15_000], [reposicao, 60_000], [limpeza, 3600_000]]) setInterval(fn, ms).unref();
  pedidos();
}

/** Só uma função por vez pega a tarefa, mesmo com muitas visitas juntas. */
const minhaVez = async (nome, segundos) => (await q('UPDATE tarefas SET rodou_em = UTC_TIMESTAMP() WHERE nome = ? AND rodou_em <= UTC_TIMESTAMP() - INTERVAL ? SECOND', [nome, segundos])).affectedRows === 1;

// Sem relógio, cada chamada manda vários lotes. Para antes do tempo máximo da função (60 s, no vercel.json).
const filaDeNovidades = seguro('enviar novidades', async () => {
  const fim = Date.now() + 30_000;
  while (await enviarFila() === POR_VEZ && Date.now() < fim);
});

export async function rodarTarefas() {
  if (await minhaVez('rotina', 50)) for (const fn of [pedidos, reposicao, filaDeNovidades]) await fn();
  if (await minhaVez('limpeza', 3600)) await limpeza();
}

let ultima = 0;
/** Em funções: no máximo uma vez por minuto, depois de entregar a página, sem atrasar o visitante. */
export function tarefasPorVisita(req, res, next) {
  if (Date.now() - ultima > 60_000) {
    ultima = Date.now();
    segundoPlano(seguro('rotina', rodarTarefas)());
  }
  next();
}

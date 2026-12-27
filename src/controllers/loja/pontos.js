import { randomUUID } from 'node:crypto';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Pontos from '../../models/Pontos.js';
import * as pontos from '../../services/pontos.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { id, validar, z } from '../../utils/validacao.js';

export async function ver(req, res) {
  const { cfg } = res.locals, { clienteId } = req.session;
  if (!cfg.pontos_ativo) throw naoEncontrado('O programa de pontos não está disponível.');
  const [premios, saldo, extrato, trocas] = await Promise.all([
    Pontos.recompensas(), clienteId ? Pontos.saldo(clienteId) : 0, clienteId ? Pontos.extrato(clienteId) : [], clienteId ? Pontos.resgatesDoCliente(clienteId) : []
  ]);
  if (clienteId) res.set('Cache-Control', 'no-store');
  res.render('loja/pontos', { titulo: 'Pontos', descricao: 'Compre na Seven Store, junte pontos e troque por cupons e brindes.', premios: premios.map(p => ({ ...p, chave: randomUUID() })), saldo, extrato, trocas });
}

export async function trocar(req, res) {
  const { cfg } = res.locals;
  if (!cfg.pontos_ativo || !cfg.pontos_trocas) throw new ErroNegocio('As trocas de pontos estão pausadas no momento.', { status: 409 });
  if (!req.session.clienteId) return res.redirect('/conta/entrar?voltar=/pontos');
  const d = validar(z.object({ recompensa_id: id, chave: z.uuid() }), req.body);
  try {
    const r = await pontos.trocar({ clienteId: req.session.clienteId, recompensaId: d.recompensa_id, chave: d.chave });
    avisarNaProxima(req, r.cupom ? `Troca feita! Seu cupom é ${r.cupom}.` : `Troca feita! O código do seu brinde é ${r.codigo}.`);
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    avisarNaProxima(req, erro.message, 'erro');
  }
  res.redirect(303, '/pontos#minhas-trocas');
}

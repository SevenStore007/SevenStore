// Programa de pontos: quanto cada compra vale, a troca por prêmios e o cancelamento de uma troca.
import { transacao } from '../config/db.js';
import * as Pagamento from '../models/Pagamento.js';
import * as Pontos from '../models/Pontos.js';
import { ErroNegocio, naoEncontrado } from '../utils/erros.js';
import * as email from './email.js';
import { pontosDaCompra } from './precos.js';
import { segundoPlano } from '../utils/segundoPlano.js';

/** Regra em vigor, ou null com o programa desligado. */
export const regra = cfg => cfg.pontos_ativo ? { cada: cfg.pontos_cada, ganha: cfg.pontos_ganha } : null;

const VALE = ['pago', 'em_separacao', 'enviado', 'entregue'];
/** Quanto o pedido vale agora: só produtos, sem frete, menos o que já foi devolvido em dinheiro. */
async function devidos(pedido) {
  if (!VALE.includes(pedido.status)) return 0;
  return pontosDaCompra(pedido.total - pedido.frete - await Pagamento.devolvidoAoCliente(pedido.id), { cada: pedido.pontos_cada, ganha: pedido.pontos_ganha });
}

/**
 * Deixa os pontos do pedido certos: credita quando é pago, tira quando é cancelado, devolvido ou reembolsado.
 * Pode rodar várias vezes: só lança a diferença. Chamar com o pedido travado, dentro da transação.
 */
export async function acertar(pedido) {
  if (!pedido.cliente_id || !pedido.pontos_cada) return;
  const diferenca = await devidos(pedido) - await Pontos.lancadosNoPedido(pedido.id);
  if (diferenca) await Pontos.lancar({ clienteId: pedido.cliente_id, tipo: diferenca > 0 ? 'compra' : 'estorno', pontos: diferenca, motivo: `Pedido ${pedido.codigo}`, pedidoId: pedido.id });
}

export async function trocar({ clienteId, recompensaId, chave }) {
  let novo = false;
  const resgate = await transacao(async () => {
    const cliente = await Pontos.travarCliente(clienteId);
    if (!cliente) throw new ErroNegocio('Entre na sua conta para trocar os pontos.', { status: 401 });
    // Clique duplo: devolve a troca que já foi feita.
    const repetida = await Pontos.resgatePorChave(chave);
    if (repetida) {
      if (repetida.cliente_id !== clienteId) throw new ErroNegocio('Recarregue a página e tente de novo.', { status: 409 });
      return repetida;
    }
    const r = await Pontos.travarRecompensa(recompensaId);
    if (!r?.ativo) throw new ErroNegocio('Esse prêmio não está mais disponível.', { status: 409 });
    if (r.estoque === 0) throw new ErroNegocio('Esse prêmio acabou.', { status: 409 });
    if (r.por_cliente && await Pontos.vezesQueTrocou(clienteId, r.id) >= r.por_cliente) throw new ErroNegocio('Você já trocou esse prêmio o máximo de vezes.', { status: 409 });
    const saldo = await Pontos.saldo(clienteId);
    if (saldo < r.pontos) throw new ErroNegocio(`Faltam ${r.pontos - saldo} pontos para esse prêmio.`, { status: 409 });
    const cupomId = r.tipo === 'cupom' ? await Pontos.criarCupom(r, clienteId) : null;
    const id = await Pontos.criarResgate({ chave, clienteId, recompensa: r, cupomId });
    await Pontos.lancar({ clienteId, tipo: 'troca', pontos: -r.pontos, motivo: r.nome, resgateId: id });
    if (r.estoque !== null) await Pontos.mudarEstoque(r.id, -1);
    novo = true;
    return Pontos.resgatePorId(id);
  });
  if (novo) segundoPlano(email.trocaDePontos(resgate).catch(email.registrarFalha));
  return resgate;
}

/** Entrega o brinde ou cancela a troca, devolvendo os pontos. */
export const resolver = (id, acao, funcionario) => transacao(async () => {
  const r = await Pontos.travarResgate(id);
  if (!r) throw naoEncontrado('Troca não encontrada.');
  if (r.status === 'cancelado' || (acao === 'entregar' && r.status !== 'pendente')) throw new ErroNegocio('Essa troca já foi resolvida.', { status: 409 });
  if (acao === 'cancelar') {
    if (r.tipo === 'brinde' && r.status === 'entregue') throw new ErroNegocio('Esse brinde já foi entregue.', { status: 409 });
    if (r.cupom_id && !await Pontos.cancelarCupom(r.cupom_id)) throw new ErroNegocio('Esse cupom já foi usado. A troca não pode ser cancelada.', { status: 409 });
    await Pontos.lancar({ clienteId: r.cliente_id, tipo: 'troca_cancelada', pontos: r.pontos, motivo: `Troca cancelada: ${r.nome}`, resgateId: r.id, funcionarioId: funcionario.id });
    if (r.recompensa_id) await Pontos.mudarEstoque(r.recompensa_id, 1);
  }
  await Pontos.resolverResgate(r.id, acao === 'entregar' ? 'entregue' : 'cancelado', funcionario.id);
  return r;
});

/** Correção feita pela equipe, sempre com motivo. O saldo não fica negativo por aqui. */
export const ajustar = ({ clienteId, pontos, motivo, funcionario }) => transacao(async () => {
  if (!await Pontos.travarCliente(clienteId)) throw naoEncontrado('Cliente não encontrado.');
  const saldo = await Pontos.saldo(clienteId);
  if (pontos < 0 && saldo + pontos < 0) throw new ErroNegocio(`O cliente tem ${saldo} pontos.`, { status: 409 });
  await Pontos.lancar({ clienteId, tipo: 'ajuste', pontos, motivo, funcionarioId: funcionario.id });
  return saldo + pontos;
});

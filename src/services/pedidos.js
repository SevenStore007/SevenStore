// Ciclo de vida do pedido: criação, pagamento, mudança de status, trocas e devoluções.
import { depoisDeGravar, transacao } from '../config/db.js';
import * as Cupom from '../models/Cupom.js';
import * as Devolucao from '../models/Devolucao.js';
import * as Estoque from '../models/Estoque.js';
import * as Pagamento from '../models/Pagamento.js';
import * as Pedido from '../models/Pedido.js';
import * as Produto from '../models/Produto.js';
import { ErroNegocio, naoEncontrado } from '../utils/erros.js';
import { STATUS_PEDIDO } from '../utils/formatos.js';
import * as email from './email.js';
import { FOLGA_BOLETO_DIAS } from './mercadoPago.js';
import * as pagamentos from './pagamentos.js';
import * as pontos from './pontos.js';
import { calcularTotais, problemaCupom, subtotalDe } from './precos.js';
import { segundoPlano } from '../utils/segundoPlano.js';

/** O e-mail só sai quando a mudança está gravada, e ninguém espera por ele. */
const avisar = (nome, ...dados) => depoisDeGravar(() => { segundoPlano(email[nome](...dados).catch(email.registrarFalha)); });

/** Junta o que foi pedido (variação e quantidade) com preço e estoque atuais do banco. */
export async function montarItens(linhas) {
  const dados = await Produto.itensPorVariacao(linhas.map(l => l.variacao_id));
  return linhas.flatMap(l => {
    const d = dados.find(x => x.variacao_id === l.variacao_id);
    return d ? [{ ...d, quantidade: l.quantidade }] : [];
  });
}

async function baixarEstoque(pedido, itens, funcionarioId = null) {
  await Estoque.travar(itens.map(i => i.variacao_id));
  for (const i of itens) {
    await Estoque.movimentar({ variacaoId: i.variacao_id, tipo: 'venda', quantidade: -i.quantidade, motivo: `Pedido ${pedido.codigo}`, pedidoId: pedido.id, funcionarioId });
  }
}

/**
 * Fecha a compra do site. Preço, cupom e estoque são lidos do banco dentro da transação; do navegador só chegam
 * a variação, a quantidade e as escolhas. `totalVisto` é o valor que a pessoa viu: se algo mudou, ela confirma de novo.
 */
export async function criarDoSite({ linhas, comprador, endereco, forma, cupomCodigo, frete, clienteId, chaveEnvio, totalVisto, cfg }) {
  let repetido = await Pedido.porChaveEnvio(chaveEnvio);
  if (repetido) return repetido;

  const pedido = await transacao(async () => {
    if (!linhas.length) throw new ErroNegocio('Seu carrinho está vazio.');
    await Estoque.travar(linhas.map(l => l.variacao_id));
    // Clique duplo: o primeiro envio pode ter terminado enquanto este esperava a trava.
    repetido = await Pedido.porChaveEnvio(chaveEnvio);
    if (repetido) return repetido;
    const itens = await montarItens(linhas);
    if (itens.length !== linhas.length) throw new ErroNegocio('Um dos produtos saiu do catálogo. Confira o carrinho.', { status: 409 });
    const parado = itens.find(i => i.fora_de_estoque);
    if (parado) throw new ErroNegocio(`${parado.nome} ficou fora de estoque. Confira o carrinho.`, { status: 409 });

    let cupom = null;
    if (cupomCodigo) {
      cupom = await Cupom.porCodigo(cupomCodigo, { travar: true, clienteId });
      const problema = problemaCupom(cupom, subtotalDe(itens));
      if (problema) throw new ErroNegocio(problema, { status: 409 });
    }
    const totais = calcularTotais({ itens, cupom, frete: frete.valor, forma, pixPercentual: cfg.pix_percentual });
    if (totais.total !== totalVisto) throw new ErroNegocio('Os valores mudaram desde que você abriu esta página. Confira o novo total e confirme.', { status: 409 });
    if (totais.total <= 0) throw new ErroNegocio('O total do pedido precisa ser maior que zero.');

    // Só ganha pontos quem está com a conta aberta. A regra de hoje fica guardada no pedido.
    const regra = clienteId ? pontos.regra(cfg) : null;
    const novo = await Pedido.inserir({
      ...comprador, ...endereco, ...totais, chave_envio: chaveEnvio, origem: 'site', cliente_id: clienteId, forma_pagamento: forma,
      cupom_id: cupom?.id, cupom_codigo: cupom?.codigo, frete_servico: frete.nome, frete_servico_id: frete.servicoId, frete_prazo: frete.prazo, entrega_propria: frete.propria ? 1 : 0, pontos_cada: regra?.cada, pontos_ganha: regra?.ganha,
      reservado_ate: new Date(Date.now() + (forma === 'boleto' ? (cfg.boleto_dias + FOLGA_BOLETO_DIAS) * 1440 : cfg.minutos_reserva) * 60_000)
    }, itens);
    if (cupom) await Cupom.usar(cupom.id);
    await baixarEstoque(novo, itens);
    await Pedido.registrar(novo.id, 'aguardando_pagamento', 'Site', 'Pedido criado');
    return novo;
  });
  if (!repetido) avisar('pedidoCriado', pedido);
  return pedido;
}

/** Venda registrada pela equipe (WhatsApp ou loja física). */
export async function criarManual({ linhas, comprador, origem, forma, status, desconto, frete, observacao, funcionario }) {
  return transacao(async () => {
    if (!linhas.length) throw new ErroNegocio('Adicione pelo menos um produto.');
    await Estoque.travar(linhas.map(l => l.variacao_id));
    const itens = await montarItens(linhas);
    if (itens.length !== linhas.length) throw new ErroNegocio('Um dos produtos está oculto ou foi removido do catálogo.');
    const subtotal = subtotalDe(itens);
    if (desconto > subtotal) throw new ErroNegocio('O desconto é maior do que o valor dos produtos.', { campos: { desconto: 'Maior que os produtos.' } });
    const pedido = await Pedido.inserir({
      ...comprador, origem, status, forma_pagamento: forma, subtotal, desconto_manual: desconto, frete, total: subtotal - desconto + frete,
      observacao, funcionario_id: funcionario.id, pago_em: status === 'aguardando_pagamento' ? null : new Date()
    }, itens);
    await baixarEstoque(pedido, itens, funcionario.id);
    await Pedido.registrar(pedido.id, status, funcionario.nome, 'Venda registrada no painel');
    await Produto.recalcularVendidos(itens.map(i => i.produto_id));
    return pedido;
  });
}

async function repor(pedido, itens, tipo, funcionarioId) {
  for (const i of itens) {
    const falta = i.quantidade - i.em_estoque;
    if (falta <= 0) continue;
    await Estoque.movimentar({ variacaoId: i.variacao_id, tipo, quantidade: falta, motivo: `Pedido ${pedido.codigo}`, pedidoId: pedido.id, funcionarioId });
    await Pedido.marcarReposto(i.id, falta);
  }
}

/** `somenteDe` recusa a mudança se o pedido já saiu daquele status enquanto esta chamada esperava a trava. */
export async function mudarStatus(pedidoId, novo, { autor, funcionarioId = null, nota = null, rastreio, repor: devolverAoEstoque = false, somenteDe = null }) {
  const pedido = await transacao(async () => {
    const atual = await Pedido.travarPorId(pedidoId);
    if (!atual) throw naoEncontrado('Pedido não encontrado.');
    if ((somenteDe && atual.status !== somenteDe) || !Pedido.TRANSICOES[atual.status].includes(novo)) {
      throw new ErroNegocio(`Um pedido “${STATUS_PEDIDO[atual.status]}” não pode passar para “${STATUS_PEDIDO[novo] || novo}”.`, { status: 409 });
    }
    const itens = await Pedido.itens(pedidoId);
    let alerta;
    if (['cancelado', 'devolvido'].includes(novo)) alerta = null;
    if (novo === 'cancelado') {
      // Cancelar não devolve o dinheiro: o aviso fica no painel até alguém reembolsar.
      if (atual.pago_em && await Pagamento.devolvidoAoCliente(pedidoId) < atual.total) alerta = Pagamento.FALTA_REEMBOLSO;
      await repor(atual, itens, 'cancelamento', funcionarioId);
      if (atual.cupom_id) await Cupom.devolver(atual.cupom_id);
    }
    if (novo === 'devolvido' && devolverAoEstoque) await repor(atual, itens, 'devolucao', funcionarioId);
    await Pedido.atualizar(pedidoId, {
      status: novo, rastreio, alerta,
      ...(novo === 'pago' && { pago_em: new Date() })
    });
    await Pedido.registrar(pedidoId, novo, autor, nota);
    await Produto.recalcularVendidos(itens.map(i => i.produto_id));
    const mudado = await Pedido.porId(pedidoId);
    await pontos.acertar(mudado);
    return { ...mudado, anterior: atual.status };
  });
  if (novo === 'cancelado') await pagamentos.cancelarAbertos(pedidoId);
  if (novo === 'pago') avisar('pagamentoConfirmado', pedido);
  // As etapas da entrega são avisadas a quem comprou pela conta. Nas vendas da equipe, a todos.
  const etapa = { em_separacao: 'pedidoEmSeparacao', enviado: 'pedidoEnviado', entregue: 'pedidoEntregue' }[novo];
  if (etapa && (pedido.cliente_id || pedido.origem !== 'site')) avisar(etapa, pedido);
  if (novo === 'cancelado') avisar('pedidoCancelado', pedido);
  return pedido;
}

/** Chamado quando o provedor confirma o pagamento. Repetir a chamada não tem efeito. */
export async function confirmarPagamento(pedidoId) {
  const atrasado = await transacao(async () => {
    const p = await Pedido.travarPorId(pedidoId);
    if (p.status === 'aguardando_pagamento') {
      await mudarStatus(pedidoId, 'pago', { autor: 'Pagamento on-line' });
      return null;
    }
    if (p.status !== 'cancelado' || p.pago_em) return null;

    // O dinheiro chegou depois que a reserva venceu. O estoque precisa ser baixado de novo, se ainda houver.
    const itens = await Pedido.itens(pedidoId);
    let alerta = null;
    try {
      const saldos = await Estoque.travar(itens.map(i => i.variacao_id));
      if (itens.some(i => saldos.find(s => s.id === i.variacao_id).estoque < i.quantidade)) throw new ErroNegocio('sem saldo');
      await baixarEstoque(p, itens);
      for (const i of itens) await Pedido.marcarReposto(i.id, -i.em_estoque);
    } catch (erro) {
      if (!(erro instanceof ErroNegocio)) throw erro;
      alerta = 'Pago depois do prazo e sem estoque. Combine com o cliente ou faça o reembolso.';
    }
    if (p.cupom_id) {
      // O cancelamento tinha devolvido o cupom, e ele pode ter sido usado em outra compra.
      const cupom = await Cupom.porCodigo(p.cupom_codigo, { travar: true, clienteId: p.cliente_id });
      if (!alerta && cupom?.limite_uso != null && cupom.usos >= cupom.limite_uso) alerta = 'Pago depois de cancelado, com um cupom que já foi usado em outra compra. Confira antes de separar.';
      await Cupom.usar(p.cupom_id);
    }
    await Pedido.atualizar(pedidoId, { status: 'pago', pago_em: new Date(), alerta });
    await Pedido.registrar(pedidoId, 'pago', 'Pagamento on-line', alerta || 'Pago depois do prazo; estoque reservado novamente');
    await Produto.recalcularVendidos(itens.map(i => i.produto_id));
    const pago = await Pedido.porId(pedidoId);
    await pontos.acertar(pago);
    return pago;
  });
  if (atrasado) avisar(atrasado.alerta ? 'pagoSemEstoque' : 'pagamentoConfirmado', atrasado);
}

/** Cancela pedidos não pagos no prazo e devolve o estoque. */
export async function cancelarVencidos() {
  let n = 0;
  for (const { id } of await Pedido.vencidos()) {
    try {
      await mudarStatus(id, 'cancelado', { autor: 'Sistema', nota: 'Prazo de pagamento encerrado', somenteDe: 'aguardando_pagamento' });
      n++;
    } catch (erro) {
      // Outro processo pode ter confirmado o pagamento entre a busca e o cancelamento.
      if (!(erro instanceof ErroNegocio)) throw erro;
    }
  }
  return n;
}

/** O cliente desiste antes de pagar. As peças voltam na hora para o estoque. */
export async function cancelarPeloCliente(pedidoId) {
  if ((await Pagamento.doPedido(pedidoId)).some(p => ['in_process', 'authorized'].includes(p.status))) {
    throw new ErroNegocio('Seu pagamento está em análise. Espere o resultado ou fale com a loja.', { status: 409 });
  }
  return mudarStatus(pedidoId, 'cancelado', { autor: 'Cliente', nota: 'Cancelado pelo cliente', somenteDe: 'aguardando_pagamento' });
}

/** Abre uma troca ou devolução, a pedido do cliente ou da equipe. */
export const solicitarDevolucao = (pedidoId, { tipo, motivo, itens }, funcionarioId = null) => transacao(async () => {
  const pedido = await Pedido.travarPorId(pedidoId);
  if (!['enviado', 'entregue'].includes(pedido?.status)) throw new ErroNegocio('Só é possível pedir troca ou devolução depois do envio.');
  const [doPedido, usadas] = await Promise.all([Pedido.itens(pedidoId), Devolucao.comprometidas(pedidoId)]);
  const escolhidos = itens.filter(i => i.quantidade > 0);
  if (!escolhidos.length) throw new ErroNegocio('Escolha pelo menos um item.');
  for (const e of escolhidos) {
    const item = doPedido.find(i => i.id === e.itemId);
    const livre = item ? item.quantidade - Number(usadas.find(u => u.id === item.id)?.n || 0) : 0;
    if (e.quantidade > livre) throw new ErroNegocio('A quantidade escolhida é maior do que a disponível para troca ou devolução.');
  }
  return Devolucao.criar({ pedidoId, tipo, motivo, funcionarioId, status: funcionarioId ? 'aprovada' : 'solicitada' }, escolhidos);
});

/** Aprova, recusa ou conclui. Ao concluir: repõe o estoque, baixa a peça da troca e faz o reembolso. */
export async function resolverDevolucao(devolucaoId, { acao, resposta, reporEstoque, reembolso, trocas = {}, funcionario }) {
  const r = await transacao(async () => {
    const d = await Devolucao.travar(devolucaoId);
    if (!d) throw naoEncontrado('Solicitação não encontrada.');
    const destino = { aprovar: 'aprovada', recusar: 'recusada', concluir: 'concluida' }[acao];
    const permitido = { solicitada: ['aprovada', 'recusada'], aprovada: ['concluida', 'recusada'] }[d.status] || [];
    if (!permitido.includes(destino)) throw new ErroNegocio('Essa solicitação já foi resolvida.', { status: 409 });

    let porFora = false;
    if (destino === 'concluida') {
      const pedido = await Pedido.travarPorId(d.pedido_id);
      const itens = await Devolucao.itens(d.id);
      if (reembolso + await Pagamento.devolvidoAoCliente(pedido.id) > pedido.total) throw new ErroNegocio('Somando o que já foi devolvido, o reembolso fica maior do que o total do pedido.');
      const doPedido = await Pedido.itens(pedido.id);
      for (const i of itens) {
        // Se o pedido já foi marcado como devolvido, as peças podem ter voltado antes.
        const original = doPedido.find(x => x.id === i.pedido_item_id), volta = Math.min(i.quantidade, original.quantidade - original.em_estoque);
        if (reporEstoque && volta > 0) {
          await Estoque.movimentar({ variacaoId: i.variacao_id, tipo: 'devolucao', quantidade: volta, motivo: `Pedido ${pedido.codigo}`, pedidoId: pedido.id, funcionarioId: funcionario.id });
          await Pedido.marcarReposto(i.pedido_item_id, volta);
        }
        if (d.tipo === 'troca') {
          const nova = trocas[i.id];
          const variacao = nova && await Produto.variacaoPorId(nova);
          if (!variacao || variacao.produto_id !== i.produto_id) throw new ErroNegocio('Escolha a peça que vai no lugar de cada item.');
          await Estoque.movimentar({ variacaoId: nova, tipo: 'saida', quantidade: -i.quantidade, motivo: `Troca do pedido ${pedido.codigo}`, pedidoId: pedido.id, funcionarioId: funcionario.id });
          await Devolucao.definirTroca(i.id, nova);
        }
      }
      await Devolucao.resolver(d.id, { status: destino, resposta, reembolso, funcionarioId: funcionario.id });
      if (await Produto.devolveuTudo(pedido.id) && Pedido.TRANSICOES[pedido.status].includes('devolvido')) {
        await mudarStatus(pedido.id, 'devolvido', { autor: funcionario.nome, funcionarioId: funcionario.id, nota: 'Todos os itens foram devolvidos' });
      }
      await Produto.recalcularVendidos(doPedido.map(i => i.produto_id));
      // Por último: se o provedor recusar, a transação inteira é desfeita.
      if (reembolso > 0) porFora = !await pagamentos.reembolsar(pedido.id, reembolso, `devolucao-${d.id}`);
      await pontos.acertar(await Pedido.porId(pedido.id));
    } else {
      await Devolucao.resolver(d.id, { status: destino, resposta, funcionarioId: funcionario.id });
    }
    return { devolucao: d, destino, porFora };
  });
  avisar('devolucaoAtualizada', await Pedido.porId(r.devolucao.pedido_id), { tipo: r.devolucao.tipo, destino: r.destino, resposta, reembolso: r.destino === 'concluida' ? reembolso : 0 });
  return r;
}

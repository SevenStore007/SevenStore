import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { before, beforeEach } from 'node:test';
import { comprar, Configuracao, criarCliente, criarFrete, criarFuncionario, criarProduto, entrarNoPainel, Estoque, limpar, Navegador, Produto, q, saldo as estoqueDe, um } from '../apoio.js';
import * as Cliente from '../../src/models/Cliente.js';
import * as Pontos from '../../src/models/Pontos.js';
import { enviados } from '../../src/services/email.js';
import * as pagamentos from '../../src/services/pagamentos.js';
import * as pedidos from '../../src/services/pedidos.js';
import * as pontos from '../../src/services/pontos.js';
import { avisarReposicao } from '../../src/services/reposicao.js';

let produto, gerente, vendedor, dono;
const equipe = { id: null, nome: 'Teste' };
before(async () => {
  await limpar();
  await criarFrete();
  [gerente, vendedor, dono] = await Promise.all(['Gerente', 'Vendedor', 'Proprietário'].map(async p => entrarNoPainel(await criarFuncionario(p, `${p[0].toLowerCase()}@equipe.com.br`))));
  await q("INSERT INTO recompensas (nome, tipo, pontos, cupom_tipo, cupom_valor, cupom_dias) VALUES ('Cupom 10%', 'cupom', 5, 'percentual', 10, 30)");
  await q("INSERT INTO recompensas (nome, tipo, pontos, estoque) VALUES ('Chaveiro', 'brinde', 8, 1)");
});
beforeEach(async () => {
  await Configuracao.salvar({ pontos_ativo: true, pontos_trocas: true, pontos_cada: 1000, pontos_ganha: 1 });
  produto = await criarProduto({ estoque: 20 });
});
let n = 0;
const pagar = async (navegador, opcoes) => { const c = await comprar(navegador, produto, { forma: 'credito', ...opcoes }); await pagamentos.simular(c.pedido, true); return c; };
const premio = async nome => (await um('SELECT id FROM recompensas WHERE nome = ?', [nome])).id;
const cliente = () => criarCliente(`p${++n}@teste.com.br`);

test('pontos entram sozinhos quando o pagamento confirma, sem contar o frete, e uma vez só', async () => {
  const c = await cliente(), { pedido, codigo } = await comprar(c, produto, { forma: 'credito' });
  assert.equal(await Pontos.saldo(c.id), 0, 'antes de pagar');
  assert.equal(pedido.total, 12000, 'R$ 100 em produtos e R$ 20 de frete');
  await pagamentos.simular(pedido, true);
  await pagamentos.simular(pedido, true);
  assert.equal(await Pontos.saldo(c.id), 10);
  assert.ok((await c.abrir(`/pedido/${codigo}`)).text.includes('Você ganhou'));
});

test('compra sem conta não gera pontos, nem se o pedido for guardado na conta depois', async () => {
  const n1 = new Navegador(), { pedido } = await pagar(n1);
  assert.equal(pedido.pontos_cada, null);
  const c = await cliente();
  await q('UPDATE pedidos SET cliente_id = ? WHERE id = ?', [c.id, pedido.id]);
  await pedidos.mudarStatus(pedido.id, 'enviado', { autor: 'Teste' });
  assert.equal(await Pontos.saldo(c.id), 0);
});

test('cancelar tira os pontos; devolver parte do dinheiro tira só a parte', async () => {
  const c = await cliente(), a = await pagar(c), b = await pagar(c);
  assert.equal(await Pontos.saldo(c.id), 20);
  await pedidos.mudarStatus(a.pedido.id, 'cancelado', { autor: 'Teste' });
  assert.equal(await Pontos.saldo(c.id), 10);
  await gerente.abrir(`/admin/pedidos/${b.pedido.id}`);
  assert.equal((await gerente.enviar(`/admin/pedidos/${b.pedido.id}/reembolso`, { valor: '35,00', disponivel: 12000 })).status, 302);
  assert.equal(await Pontos.saldo(c.id), 6, 'sobraram R$ 65 em produtos');
});

test('mudar a regra não altera pedido já feito', async () => {
  const c = await cliente(), { pedido } = await comprar(c, produto, { forma: 'credito' });
  await gerente.abrir('/admin/pontos');
  assert.equal((await gerente.enviar('/admin/pontos/regra', { pontos_cada: '0,50', pontos_ganha: 1 })).status, 422);
  assert.equal((await gerente.enviar('/admin/pontos/regra', { pontos_cada: '5,00', pontos_ganha: 3 })).status, 302);
  await pagamentos.simular(pedido, true);
  assert.equal(await Pontos.saldo(c.id), 10);
  await pagar(c);
  assert.equal(await Pontos.saldo(c.id), 10 + 60);
});

test('trocar por cupom: desconta os pontos, vale só para o dono e uma vez', async () => {
  const c = await cliente();
  await pagar(c);
  enviados.length = 0;
  await c.abrir('/pontos');
  const chave = randomUUID(), pedido = { recompensa_id: await premio('Cupom 10%'), chave };
  await c.enviar('/pontos/trocar', pedido);
  await c.enviar('/pontos/trocar', pedido);
  assert.equal(await Pontos.saldo(c.id), 5, 'clique duplo troca uma vez');
  const { codigo } = await um('SELECT codigo FROM cupons WHERE cliente_id = ?', [c.id]);
  assert.match(codigo, /^PONTOS-[A-Z2-9]{8}$/);
  assert.ok(enviados.some(e => e.texto.includes(codigo)));
  assert.ok((await c.abrir('/pontos')).text.includes(codigo));

  const outro = await cliente();
  const naoVale = await comprar(outro, produto, { cupom: codigo, forma: 'credito' });
  assert.equal(naoVale.pedido.desconto_cupom, 0, 'cupom de outra pessoa');
  const r = await comprar(c, produto, { cupom: codigo, forma: 'credito' });
  assert.equal(r.pedido.desconto_cupom, 1000);
  assert.equal((await comprar(c, produto, { cupom: codigo, forma: 'credito' })).pedido.desconto_cupom, 0, 'já usado');
  const { id } = await um('SELECT id FROM resgates WHERE cliente_id = ?', [c.id]);
  await assert.rejects(pontos.resolver(id, 'cancelar', equipe), /já foi usado/);
  assert.ok(!(await gerente.abrir('/admin/cupons')).text.includes(codigo), 'cupom pessoal não polui a lista da loja');
});

test('trocar por brinde: estoque, fila da equipe, entrega e cancelamento', async () => {
  const a = await cliente(), b = await cliente(), id = await premio('Chaveiro');
  await pagar(a);
  await pagar(b);
  const r = await Promise.allSettled([a, b].map(x => pontos.trocar({ clienteId: x.id, recompensaId: id, chave: randomUUID() })));
  assert.deepEqual(r.map(x => x.status).sort(), ['fulfilled', 'rejected'], 'só havia um');
  const t = r.find(x => x.status === 'fulfilled').value;
  assert.ok((await gerente.abrir('/admin/pontos')).text.includes('Entregar brinde'));
  assert.equal((await vendedor.enviar(`/admin/pontos/trocas/${t.id}`, { acao: 'entregar' })).status, 403);
  await gerente.abrir('/admin/pontos');
  await gerente.enviar(`/admin/pontos/trocas/${t.id}`, { acao: 'cancelar' });
  assert.equal(await Pontos.saldo(t.cliente_id), 10, 'os pontos voltam');
  const de_novo = await pontos.trocar({ clienteId: t.cliente_id, recompensaId: id, chave: randomUUID() });
  await pontos.resolver(de_novo.id, 'entregar', equipe);
  await assert.rejects(pontos.resolver(de_novo.id, 'cancelar', equipe), /já foi entregue/);
});

test('duas trocas ao mesmo tempo não gastam os mesmos pontos', async () => {
  const c = await cliente(), id = await premio('Cupom 10%');
  await pontos.ajustar({ clienteId: c.id, pontos: 7, motivo: 'Teste', funcionario: equipe });
  const r = await Promise.allSettled([1, 2, 3].map(() => pontos.trocar({ clienteId: c.id, recompensaId: id, chave: randomUUID() })));
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
  assert.equal(await Pontos.saldo(c.id), 2);
});

test('botões do painel: pausar trocas e desligar tudo', async () => {
  const c = await cliente();
  await pagar(c);
  await gerente.abrir('/admin/pontos');
  await gerente.enviar('/admin/pontos/alternar', { parte: 'trocas', ligar: '0' });
  assert.ok((await c.abrir('/pontos')).text.includes('As trocas estão pausadas'));
  assert.equal((await c.enviar('/pontos/trocar', { recompensa_id: await premio('Cupom 10%'), chave: randomUUID() })).status, 409);
  await gerente.abrir('/admin/pontos');
  await gerente.enviar('/admin/pontos/alternar', { parte: 'programa', ligar: '0' });
  assert.equal((await c.abrir('/pontos')).status, 404);
  assert.ok(!(await c.abrir(`/produto/${produto.slug}`)).text.includes('/pontos'), 'nada sobre pontos no site');
  assert.equal((await comprar(c, produto, { forma: 'credito' })).pedido.pontos_cada, null);
  assert.equal(await Pontos.saldo(c.id), 10, 'o saldo fica guardado');
});

test('prêmio: cadastro completo pelo painel, validação e ajuste de pontos com motivo', async () => {
  await gerente.abrir('/admin/recompensas/novo');
  assert.equal((await gerente.enviar('/admin/recompensas/novo', { nome: 'Sem valor', pontos: 10, tipo: 'cupom' })).status, 422);
  assert.equal((await gerente.enviar('/admin/recompensas/novo', { nome: 'Vale 20', pontos: 10, tipo: 'cupom', cupom_tipo: 'fixo', cupom_valor: '20,00', cupom_dias: 15, ativo: '1' })).status, 302);
  assert.equal((await um("SELECT cupom_valor FROM recompensas WHERE nome = 'Vale 20'")).cupom_valor, 2000);
  assert.ok((await new Navegador().abrir('/pontos')).text.includes('Vale 20'));
  const c = await cliente();
  await dono.abrir(`/admin/clientes/${c.id}`);
  assert.equal((await dono.enviar(`/admin/clientes/${c.id}/pontos`, { pontos: '30', motivo: 'Cortesia' })).status, 302);
  assert.equal((await dono.enviar(`/admin/clientes/${c.id}/pontos`, { pontos: '-31', motivo: 'Erro' })).status, 409);
  assert.equal(await Pontos.saldo(c.id), 30);
  const dados = await Cliente.exportar(c.id);
  assert.equal(dados.pontos[0].motivo, 'Cortesia', 'LGPD: o extrato vai na cópia dos dados');
});

test('fora de estoque: não vende, vai para o fim da lista e avisa quem pediu quando volta', async () => {
  const outro = await criarProduto({ nome: 'Sempre à venda', preco: 5000 });
  await dono.abrir('/admin/produtos');
  await dono.enviar(`/admin/produtos/${produto.id}/disponibilidade`);
  const v = new Navegador();
  const pagina = (await v.abrir(`/produto/${produto.slug}`)).text;
  assert.ok(pagina.includes('Produto fora de estoque') && pagina.includes('Me avise quando houver reposição') && !pagina.includes('value="comprar"'));
  assert.equal((await v.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 1 })).status, 409);
  const { produtos } = await Produto.listar({}, { ordem: 'recentes' });
  assert.equal(produtos.at(-1).id, produto.id);
  assert.ok(produtos.findIndex(p => p.id === outro.id) < produtos.length - 1);

  await v.abrir(`/produto/${produto.slug}`);
  await v.enviar(`/produto/${produto.slug}/avise-me`, { nome: 'Rita' });
  assert.equal((await um('SELECT COUNT(*) AS n FROM avisos_estoque')).n, 0, 'precisa de um contato');
  for (let i = 0; i < 2; i++) await v.enviar(`/produto/${produto.slug}/avise-me`, { nome: 'Rita Lima', email: 'rita@teste.com.br', whatsapp: '34988887777', variacao_id: produto.variacaoId });
  assert.equal((await um('SELECT COUNT(*) AS n FROM avisos_estoque')).n, 1, 'pedir de novo não duplica');
  assert.ok((await dono.abrir('/admin/reposicao')).text.includes('Esperando chegar'));

  enviados.length = 0;
  assert.equal(await avisarReposicao(), 0, 'ainda fora de estoque');
  await dono.abrir('/admin/produtos');
  await dono.enviar(`/admin/produtos/${produto.id}/disponibilidade`);
  await Estoque.ajustarPara({ variacaoId: produto.variacaoId, saldo: 0, motivo: 'Teste' });
  assert.equal(await avisarReposicao(), 0, 'à venda, mas sem peça');
  await Estoque.movimentar({ variacaoId: produto.variacaoId, tipo: 'entrada', quantidade: 3, motivo: 'Chegou' });
  assert.equal(await avisarReposicao(), 1);
  assert.equal(await avisarReposicao(), 0, 'avisa uma vez só');
  assert.deepEqual(enviados.map(e => e.para), ['rita@teste.com.br']);
  assert.ok(decodeURIComponent((await dono.abrir('/admin/reposicao')).text).includes('Já está disponível'));
});

test('produto marcado como fora de estoque com a compra já aberta: o pedido não passa', async () => {
  const v = new Navegador(), antes = await estoqueDe(produto.variacaoId);
  await v.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 1 });
  await Produto.definirForaDeEstoque(produto.id, true);
  assert.ok((await v.abrir('/carrinho')).text.includes('esgotou e saiu do carrinho'));
  assert.equal(await estoqueDe(produto.variacaoId), antes, 'a contagem das peças não muda');
});

test('menu: nomes e áreas novas, na ordem pedida', async () => {
  const { text } = await new Navegador().abrir('/'), menu = text.split('<nav class="menu"')[1].split('</nav>')[0];
  const posicoes = ['Moletons/Inverno', 'Gorro/Bandana', 'Brincos/Piercings', 'Chaveiros', 'Outros', 'Perfumaria', 'Cadarços/Laces', 'Skate Shop', 'Sport'].map(t => menu.indexOf(`>${t}<`));
  assert.ok(posicoes.every((p, i) => p > (posicoes[i - 1] ?? 0)), posicoes.join());
  for (const u of ['/categoria/skate-shop', '/categoria/sport', '/categoria/acessorios/chaveiros', '/categoria/outros/cadarcos-laces', '/categoria/acessorios/brincos']) assert.equal((await new Navegador().abrir(u)).status, 200, u);
});

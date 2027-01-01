import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test, { before, beforeEach, mock } from 'node:test';
import { app, COMPRADOR, comprar, Configuracao, criarCliente, criarFrete, criarProduto, esperarEmails, limpar, Navegador, Produto, q, saldo, SENHA, um } from '../apoio.js';
import { env } from '../../src/config/env.js';
import * as pedidos from '../../src/services/pedidos.js';
import * as pagamentos from '../../src/services/pagamentos.js';
import { enviados } from '../../src/services/email.js';
import * as Pedido from '../../src/models/Pedido.js';
import { cepsDeTeste, cotar } from '../../src/services/frete.js';
import { brl } from '../../src/utils/formatos.js';
import supertest from 'supertest';

let produto;
before(limpar);
beforeEach(async () => {
  for (const t of ['devolucao_itens', 'devolucoes', 'pagamentos', 'pedido_historico', 'estoque_movimentos', 'avaliacoes', 'pedido_itens', 'pedidos', 'cupons', 'frete_regras', 'clientes', 'promocoes']) await q(`DELETE FROM ${t}`);
  produto = await criarProduto();
  await criarFrete();
});

test('compra por Pix: total calculado no servidor, estoque reservado e pagamento confirmado', async () => {
  const n = new Navegador();
  const { pedido, codigo } = await comprar(n, produto, { quantidade: 2 });
  // 2 x 100,00, menos 3% no Pix, mais 20,00 de frete
  assert.deepEqual([pedido.subtotal, pedido.desconto_pix, pedido.frete, pedido.total], [20000, 600, 2000, 21400]);
  assert.equal(pedido.status, 'aguardando_pagamento');
  assert.equal(await saldo(produto.variacaoId), 8);
  assert.match((await n.abrir(`/pedido/${codigo}`)).text, /data:image\/png;base64/);
  await n.enviar(`/pedido/${codigo}/simular`, { resultado: 'aprovar' });
  assert.equal((await um('SELECT status FROM pedidos')).status, 'pago');
  assert.equal((await um('SELECT vendidos FROM produtos WHERE id = ?', [produto.id])).vendidos, 2);
  // Repetir o aviso não muda nada
  await pedidos.confirmarPagamento(pedido.id);
  assert.equal(await saldo(produto.variacaoId), 8);
});

test('vários pagamentos da mesma peça ao mesmo tempo: todos confirmam e contam nos vendidos', async () => {
  const compras = [];
  for (let i = 0; i < 6; i++) compras.push(await comprar(new Navegador(), produto, { forma: 'credito' }));
  await Promise.all(compras.map(c => pagamentos.simular(c.pedido, true)));
  assert.equal((await um("SELECT COUNT(*) AS n FROM pedidos WHERE status = 'pago'")).n, 6);
  assert.equal((await um('SELECT vendidos FROM produtos WHERE id = ?', [produto.id])).vendidos, 6);
});

test('filtros de cor e tamanho juntos: só a peça que existe, e a contagem de cada opção acompanha', async () => {
  const p = await criarProduto({ nome: 'Peça do filtro' }), marca = `filtro-${p.id}`;
  await q('INSERT INTO marcas (nome, slug) VALUES (?, ?)', [marca, marca]);
  await q('UPDATE produtos SET marca_id = (SELECT id FROM marcas WHERE slug = ?) WHERE id = ?', [marca, p.id]);
  const n = new Navegador();
  for (const [filtro, achou] of [['', true], ['&cor=preto', true], ['&tamanho=m', true], ['&cor=preto&tamanho=m', true], ['&cor=preto&cor=branco&tamanho=m&tamanho=g', true], ['&cor=branco', false], ['&cor=preto&tamanho=g', false]]) {
    const r = await n.abrir(`/produtos?marca=${marca}${filtro}`);
    assert.equal(r.status, 200, filtro);
    assert.equal(r.text.includes(`/produto/${p.slug}`), achou, filtro);
  }
  const facetas = await Produto.facetas({ marca: [marca], cor: ['preto'], tamanho: ['m'] });
  assert.deepEqual([facetas.cor.map(c => [c.slug, c.n]), facetas.tamanho.map(t => [t.slug, t.n])], [[['preto', 1]], [['m', 1]]]);
  const vazias = await Produto.facetas({ marca: [marca], cor: ['branco'] });
  assert.deepEqual([vazias.cor.map(c => c.slug), vazias.tamanho], [['preto'], []], 'a cor marcada não esconde as outras cores');
});

test('valores enviados pelo navegador não mudam o preço', async () => {
  const n = new Navegador();
  const { r } = await comprar(n, produto, { total: 100 });
  assert.equal(r.status, 409);
  const outro = await comprar(new Navegador(), produto, { preco: '1', subtotal: '1', desconto_pix: '9999', frete_valor: '0', status: 'pago', cliente_id: '1' });
  assert.deepEqual([outro.pedido.total, outro.pedido.status, outro.pedido.cliente_id], [11700, 'aguardando_pagamento', null]);
});

test('frete precisa ser uma opção válida para o CEP', async () => {
  const { r } = await comprar(new Navegador(), produto, { frete: 'regra-9999' });
  assert.equal(r.status, 422);
  assert.equal(await saldo(produto.variacaoId), 10);
});

test('mudança de preço no meio da compra pede nova confirmação', async () => {
  const n = new Navegador();
  await n.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 1 });
  await n.enviar('/carrinho/frete', { cep: COMPRADOR.cep });
  await n.abrir('/checkout');
  const dados = { ...COMPRADOR, forma: 'pix', acao: 'confirmar', chave: n.campo('chave'), total: n.campo('total'), frete: n.resposta.text.match(/value="(regra-\d+)"/)[1] };
  await q('UPDATE produtos SET preco = 15000 WHERE id = ?', [produto.id]);
  assert.equal((await n.enviar('/checkout', dados)).status, 409);
  assert.equal(await um('SELECT id FROM pedidos'), null);
});

test('enviar o mesmo formulário duas vezes gera um pedido só', async () => {
  const cfg = await Configuracao.carregar(), chaveEnvio = crypto.randomUUID();
  const { cep, rua, numero, bairro, cidade, uf, ...comprador } = COMPRADOR;
  const envio = () => pedidos.criarDoSite({ linhas: [{ variacao_id: produto.variacaoId, quantidade: 6 }], comprador, endereco: { cep, rua, numero, bairro, cidade, uf }, forma: 'credito', frete: { nome: 'E', valor: 0, prazo: '' }, clienteId: null, chaveEnvio, totalVisto: 60000, cfg });
  const [a, b] = await Promise.all([envio(), envio()]);
  assert.equal(a.id, b.id);
  assert.equal(await saldo(produto.variacaoId), 4);
});

test('duas compras simultâneas da última peça: só uma passa', async () => {
  const ultimo = await criarProduto({ estoque: 1 }), cfg = await Configuracao.carregar();
  const { cep, rua, numero, bairro, cidade, uf, ...comprador } = COMPRADOR;
  const r = await Promise.allSettled(Array.from({ length: 6 }, () => pedidos.criarDoSite({
    linhas: [{ variacao_id: ultimo.variacaoId, quantidade: 1 }], comprador, endereco: { cep, rua, numero, bairro, cidade, uf }, forma: 'credito', frete: { nome: 'E', valor: 0, prazo: '' }, clienteId: null, chaveEnvio: crypto.randomUUID(), totalVisto: 10000, cfg
  })));
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
  assert.ok(r.filter(x => x.status === 'rejected').every(x => /esgotou/.test(x.reason.message)));
  assert.equal(await saldo(ultimo.variacaoId), 0);
});

test('cupom: aplica, conta o uso, respeita o limite e volta no cancelamento', async () => {
  await q("INSERT INTO cupons (codigo, tipo, valor, limite_uso) VALUES ('DEZ', 'percentual', 10, 1)");
  const { pedido } = await comprar(new Navegador(), produto, { cupom: 'dez', forma: 'credito' });
  assert.deepEqual([pedido.desconto_cupom, pedido.total, pedido.cupom_codigo], [1000, 11000, 'DEZ']);
  assert.equal((await um('SELECT usos FROM cupons')).usos, 1);
  const outro = await comprar(new Navegador(), produto, { cupom: 'DEZ', forma: 'credito' });
  assert.equal(outro.pedido.desconto_cupom, 0);
  await pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'Teste' });
  assert.equal((await um('SELECT usos FROM cupons')).usos, 0);
});

test('promoção por categoria e preço promocional: vale o menor', async () => {
  const preco = async () => (await um('SELECT preco_final FROM vw_catalogo WHERE id = ?', [produto.id])).preco_final;
  assert.equal(await preco(), 10000);
  await q('UPDATE produtos SET preco_promocional = 8500 WHERE id = ?', [produto.id]);
  assert.equal(await preco(), 10000, 'só vale com a promoção ligada');
  await q('UPDATE produtos SET promocao = 1 WHERE id = ?', [produto.id]);
  assert.equal(await preco(), 8500);
  await q("INSERT INTO promocoes (nome, percentual, alvo, categoria_id) VALUES ('Camisas', 20, 'categoria', ?)", [produto.categoria_id]);
  assert.equal(await preco(), 8000);
  await q('UPDATE promocoes SET fim = UTC_TIMESTAMP() - INTERVAL 1 DAY');
  assert.equal(await preco(), 8500);
});

test('pedido não pago vence e devolve o estoque; pagamento atrasado reserva de novo', async () => {
  const { pedido } = await comprar(new Navegador(), produto, { quantidade: 4 });
  assert.equal(await pedidos.cancelarVencidos(), 0);
  await q('UPDATE pedidos SET reservado_ate = UTC_TIMESTAMP() - INTERVAL 1 MINUTE');
  assert.equal(await pedidos.cancelarVencidos(), 1);
  assert.equal(await saldo(produto.variacaoId), 10);
  await pagamentos.simular(await um('SELECT * FROM pedidos'), true);
  assert.equal((await um('SELECT status FROM pedidos')).status, 'pago');
  assert.equal(await saldo(produto.variacaoId), 6);
  await pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'Teste' });
  assert.equal(await saldo(produto.variacaoId), 10);
});

test('pagamento atrasado sem estoque marca alerta e não deixa saldo negativo', async () => {
  const { pedido } = await comprar(new Navegador(), produto, { quantidade: 4 });
  await pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'Teste' });
  await q('UPDATE produto_variacoes SET estoque = 3 WHERE id = ?', [produto.variacaoId]);
  await pagamentos.simular(pedido, true);
  const depois = await um('SELECT status, alerta FROM pedidos');
  assert.equal(depois.status, 'pago');
  assert.match(depois.alerta, /sem estoque/);
  assert.equal(await saldo(produto.variacaoId), 3);
});

test('a rotina de vencimento não cancela um pedido que acabou de ser pago', async () => {
  const { pedido } = await comprar(new Navegador(), produto, { quantidade: 2 });
  await pagamentos.simular(pedido, true);
  await assert.rejects(pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'Sistema', somenteDe: 'aguardando_pagamento' }), /não pode passar/);
  assert.equal((await um('SELECT status FROM pedidos')).status, 'pago');
  assert.equal(await saldo(produto.variacaoId), 8);
});

test('cliente cancela só antes de pagar, e só o próprio pedido', async () => {
  const n = new Navegador(), { codigo } = await comprar(n, produto, { quantidade: 2 });
  const outro = new Navegador();
  assert.equal((await outro.enviar(`/pedido/${codigo}/cancelar`)).status, 404);
  await q("UPDATE pagamentos SET status = 'in_process'");
  assert.equal((await n.enviar(`/pedido/${codigo}/cancelar`)).status, 409, 'pagamento em análise');
  await q("UPDATE pagamentos SET status = 'pending'");
  await n.enviar(`/pedido/${codigo}/cancelar`);
  assert.equal((await um('SELECT status FROM pedidos')).status, 'cancelado');
  assert.equal(await saldo(produto.variacaoId), 10);

  const pago = await comprar(n, produto);
  await n.enviar(`/pedido/${pago.codigo}/simular`, { resultado: 'aprovar' });
  assert.equal((await n.enviar(`/pedido/${pago.codigo}/cancelar`)).status, 409);
  assert.equal((await um('SELECT status FROM pedidos WHERE id = ?', [pago.pedido.id])).status, 'pago');
});

test('cancelar um pedido pago avisa que falta reembolsar, até o dinheiro voltar', async () => {
  const { pedido } = await comprar(new Navegador(), produto, { forma: 'credito' });
  const alerta = async () => (await um('SELECT alerta FROM pedidos WHERE id = ?', [pedido.id])).alerta;
  await pagamentos.simular(pedido, true);
  await pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'Teste' });
  assert.match(await alerta(), /Faça o reembolso/);
  await pagamentos.reembolsar(pedido.id, 2000, 'a');
  assert.match(await alerta(), /Faça o reembolso/);
  await pagamentos.reembolsar(pedido.id, pedido.total - 2000, 'b');
  assert.equal(await alerta(), null);
});

test('troca não tira a peça dos vendidos, devolução tira; repor não soma em dobro', async () => {
  const { pedido } = await comprar(new Navegador(), produto, { quantidade: 3, forma: 'credito' });
  await pagamentos.simular(pedido, true);
  await pedidos.mudarStatus(pedido.id, 'entregue', { autor: 'Teste' });
  const { id: itemId } = await um('SELECT id FROM pedido_itens'), funcionario = { id: null, nome: 'Teste' };
  const vendidos = async () => (await um('SELECT vendidos FROM produtos WHERE id = ?', [produto.id])).vendidos;
  const abrir = async tipo => {
    const d = await pedidos.solicitarDevolucao(pedido.id, { tipo, motivo: 'x', itens: [{ itemId, quantidade: 1 }] });
    await pedidos.resolverDevolucao(d, { acao: 'aprovar', funcionario });
    return { d, linha: await um('SELECT id FROM devolucao_itens WHERE devolucao_id = ?', [d]) };
  };
  const troca = await abrir('troca');
  await pedidos.resolverDevolucao(troca.d, { acao: 'concluir', reporEstoque: true, trocas: { [troca.linha.id]: produto.variacaoId }, reembolso: 0, funcionario });
  assert.deepEqual([await vendidos(), await saldo(produto.variacaoId)], [3, 7]);
  const devolucao = await abrir('devolucao'), pendente = await abrir('devolucao');
  await pedidos.resolverDevolucao(devolucao.d, { acao: 'concluir', reporEstoque: true, reembolso: 0, funcionario });
  assert.deepEqual([await vendidos(), await saldo(produto.variacaoId)], [2, 8]);
  await pedidos.mudarStatus(pedido.id, 'devolvido', { autor: 'Teste', repor: true });
  assert.equal(await saldo(produto.variacaoId), 9);
  await pedidos.resolverDevolucao(pendente.d, { acao: 'concluir', reporEstoque: true, reembolso: 0, funcionario });
  assert.equal(await saldo(produto.variacaoId), 9, 'a peça já tinha voltado');
});

test('cliente acompanha a troca: e-mail em cada passo, resposta guardada e observação visível', async () => {
  const n = await criarCliente(), { pedido, codigo } = await comprar(n, produto, { forma: 'credito' }), funcionario = { id: null, nome: 'Teste' };
  await pagamentos.simular(pedido, true);
  await pedidos.mudarStatus(pedido.id, 'enviado', { autor: 'Teste', nota: 'Saiu pela <transportadora>' });
  const { id: itemId } = await um('SELECT id FROM pedido_itens');
  enviados.length = 0;
  const d = await pedidos.solicitarDevolucao(pedido.id, { tipo: 'devolucao', motivo: 'x', itens: [{ itemId, quantidade: 1 }] });
  await pedidos.resolverDevolucao(d, { acao: 'aprovar', resposta: 'Pode trazer na loja', funcionario });
  await pedidos.resolverDevolucao(d, { acao: 'concluir', resposta: null, reporEstoque: true, reembolso: 1000, funcionario });
  await esperarEmails(enviados, 2);
  assert.deepEqual(enviados.map(e => e.assunto), [`Sua devolução foi aprovada: pedido ${codigo}`, `Sua devolução foi concluída: pedido ${codigo}`]);
  assert.ok(enviados[0].texto.includes('Pode trazer na loja') && enviados[1].texto.includes('10,00'));
  const { text } = await n.abrir(`/pedido/${codigo}`);
  assert.ok(text.includes('Saiu pela &lt;transportadora&gt;') && text.includes('Pode trazer na loja'));
});

test('reembolsos somados nunca passam do total, também na venda da equipe', async () => {
  const funcionario = { id: null, nome: 'Teste' };
  const p = await pedidos.criarManual({ linhas: [{ variacao_id: produto.variacaoId, quantidade: 2 }], comprador: { nome: 'Balcão' }, origem: 'loja', forma: 'dinheiro', status: 'entregue', desconto: 0, frete: 0, funcionario });
  const { id: itemId } = await um('SELECT id FROM pedido_itens');
  const concluir = async reembolso => {
    const d = await pedidos.solicitarDevolucao(p.id, { tipo: 'devolucao', motivo: 'x', itens: [{ itemId, quantidade: 1 }] });
    await pedidos.resolverDevolucao(d, { acao: 'aprovar', funcionario });
    return pedidos.resolverDevolucao(d, { acao: 'concluir', reporEstoque: true, reembolso, funcionario });
  };
  assert.equal((await concluir(15000)).porFora, true);
  await assert.rejects(concluir(6000), /maior do que o total/);
});

test('vitrine: página inicial, foto da cor escolhida e página de lista que não existe', async () => {
  await q('INSERT INTO produto_imagens (produto_id, arquivo, ordem, cor_id) VALUES (?, ?, 1, NULL), (?, ?, 2, ?)', [produto.id, 'a'.repeat(24), produto.id, 'b'.repeat(24), produto.cor_id]);
  await q("UPDATE produtos SET lancamento = 1, nome = 'Peça </script><b>' WHERE id = ?", [produto.id]);
  const n = new Navegador(), inicio = (await n.abrir('/')).text;
  assert.ok(inicio.includes('href="/categoria/camisas"') && inicio.includes('Lançamentos') && inicio.includes('% de desconto no Pix'));
  const pagina = (await n.abrir(`/produto/${produto.slug}`)).text;
  const dados = JSON.parse(pagina.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual([dados.name, dados.offers.price, dados.offers.availability], ['Peça </script><b>', '100.00', 'https://schema.org/InStock']);
  await n.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 1 });
  const carrinho = (await n.abrir('/carrinho')).text;
  assert.ok(carrinho.includes('b'.repeat(24)) && !carrinho.includes('a'.repeat(24)));
  assert.match((await n.abrir('/produtos?pagina=99&ordem=menor')).headers.location, /^\?pagina=\d&ordem=menor$/);
});

test('carrinho já está gravado quando o navegador recebe o redirecionamento', async () => {
  const servidor = app.listen(0), base = `http://127.0.0.1:${servidor.address().port}`;
  try {
    const pagina = await fetch(`${base}/contato`), cookie = pagina.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    const _csrf = (await pagina.text()).match(/name="_csrf" value="([^"]+)"/)[1];
    const adicionar = () => fetch(`${base}/carrinho`, {
      method: 'POST', redirect: 'manual', headers: { cookie, origin: 'http://localhost:3000' },
      body: new URLSearchParams({ _csrf, produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 1 })
    });
    for (let i = 0; i < 8; i++) {
      // fetch() termina quando chegam os cabeçalhos, que é quando o navegador segue o redirecionamento.
      const r = await adicionar(), sessao = r.headers.getSetCookie().find(c => c.startsWith('seven=')).split(';')[0];
      assert.ok((await (await fetch(`${base}/carrinho`, { headers: { cookie: `${cookie}; ${sessao}` } })).text()).includes(produto.nome));
    }
  } finally { servidor.closeAllConnections(); servidor.close(); }
});

test('frete demorado não apaga o que foi para o carrinho enquanto calculava', async () => {
  const n = new Navegador();
  await n.enviar('/carrinho/frete', { cep: '01001000' });
  await Configuracao.salvar({ melhor_envio_ativo: true, cep_origem: '30130000' });
  let chegou, liberar;
  const comecou = new Promise(ok => { chegou = ok; }), espera = new Promise(ok => { liberar = ok; });
  const consulta = mock.method(globalThis, 'fetch', async () => { chegou(); await espera; return Response.json([]); });
  const antes = env.melhorEnvio.token;
  env.melhorEnvio.token = 'teste';
  try {
    const calculo = n.enviar('/frete', { produto_id: produto.id, cep: '30130000', quantidade: 1 });
    await comecou;
    await n.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 1 });
    liberar();
    await calculo;
  } finally {
    consulta.mock.restore();
    env.melhorEnvio.token = antes;
    await Configuracao.salvar({ melhor_envio_ativo: false });
  }
  const { text } = await n.abrir('/carrinho');
  assert.ok(text.includes(`/produto/${produto.slug}`) && text.includes('30130-000'));
});

test('entrega da loja aparece ao lado do Melhor Envio; as outras regras ficam de reserva', async () => {
  const cfg = { melhor_envio_ativo: true, cep_origem: '38400000', frete_gratis_acima: 0 }, itens = [{ preco_final: 10000, quantidade: 1, peso_g: 300, altura_cm: 5, largura_cm: 20, comprimento_cm: 30 }];
  await criarFrete({ nome: 'Entregador da loja', valor: 1000, cep_inicio: '38400000', cep_fim: '38415999', entrega_propria: 1 });
  const falso = mock.method(globalThis, 'fetch', async () => Response.json([{ id: 1, name: 'PAC', price: '25.00', company: { name: 'Correios' }, delivery_range: { min: 4, max: 7 } }]));
  env.melhorEnvio.token = 'teste';
  const nomes = async cep => (await cotar({ cep, itens, cfg })).opcoes.map(o => o.nome);
  try {
    assert.deepEqual(await nomes('38400100'), ['Entregador da loja', 'Correios PAC']);
    assert.deepEqual(await nomes('30130000'), ['Correios PAC'], 'fora da cidade');
    falso.mock.mockImplementation(async () => { throw new Error('fora do ar'); });
    assert.deepEqual(await nomes('30130000'), ['Entrega'], 'sem o Melhor Envio, valem as regras');
  } finally { env.melhorEnvio.token = ''; falso.mock.restore(); }
});

test('LGPD: dados de quem comprou sem conta saem do pedido encerrado', async () => {
  const { pedido } = await comprar(new Navegador(), produto);
  assert.equal(await Pedido.anonimizar(pedido.id), false, 'pedido em andamento');
  await pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'Teste' });
  assert.equal(await Pedido.anonimizar(pedido.id), true);
  assert.deepEqual(await um('SELECT nome, email, telefone, rua, total FROM pedidos WHERE id = ?', [pedido.id]), { nome: 'Cliente removido', email: null, telefone: null, rua: null, total: pedido.total });
});

test('subcategoria oculta some da trilha e dos atalhos, e o produto continua à venda', async () => {
  const sub = await um("SELECT id FROM categorias WHERE slug = 'oversize'"), n = new Navegador();
  await q('UPDATE produtos SET subcategoria_id = ? WHERE id = ?', [sub.id, produto.id]);
  const paginas = async () => [(await n.abrir(`/produto/${produto.slug}`)).text, (await n.abrir('/categoria/camisas')).text.split('class="pilulas"')[1]?.split('</nav>')[0] || ''];
  assert.ok((await paginas()).every(t => t.includes('/categoria/camisas/oversize')));
  await q('UPDATE categorias SET ativo = 0 WHERE id = ?', [sub.id]);
  try {
    assert.equal((await n.abrir('/categoria/camisas/oversize')).status, 404);
    const [ficha, atalhos] = await paginas();
    assert.ok(ficha.includes('Comprar') && !ficha.split('class="trilha"')[1].split('</nav>')[0].includes('oversize') && !atalhos.includes('oversize'));
  } finally { await q('UPDATE categorias SET ativo = 1 WHERE id = ?', [sub.id]); }
});

test('webhook: só com assinatura válida, e o valor é conferido no provedor', async () => {
  const { pedido } = await comprar(new Navegador(), produto);
  Object.assign(env.mercadoPago, { token: 'TESTE', segredoWebhook: 'segredo' });
  let valor = pedido.total / 100 - 1;
  const consulta = mock.method(globalThis, 'fetch', async () => Response.json({ id: 987, status: 'approved', external_reference: pedido.codigo, currency_id: 'BRL', transaction_amount: valor, payment_type_id: 'bank_transfer' }));
  try {
    const avisar = v1 => {
      const ts = String(Date.now());
      return supertest(app).post('/webhooks/mercadopago?data.id=987&type=payment').set('x-request-id', 'r1').set('x-signature', `ts=${ts},v1=${v1 || createHmac('sha256', 'segredo').update(`id:987;request-id:r1;ts:${ts};`).digest('hex')}`).send({ type: 'payment' });
    };
    const status = async () => (await um('SELECT status FROM pedidos')).status;
    assert.equal((await avisar('00')).status, 401);
    assert.equal(consulta.mock.callCount(), 0);
    await avisar();
    assert.equal(await status(), 'aguardando_pagamento', 'valor diferente não paga o pedido');
    valor = pedido.total / 100;
    assert.equal((await avisar()).status, 200);
    assert.equal(await status(), 'pago');
    assert.equal((await avisar()).status, 200);
    assert.equal(await saldo(produto.variacaoId), 9);
    assert.equal((await um('SELECT alerta FROM pedidos')).alerta?.includes('mais de um') ?? false, false);
    await pagamentos.aplicar({ id: '988', status: 'approved', referencia: pedido.codigo, moeda: 'BRL', valor: pedido.total, tipo: 'pix' }, 'mercadopago');
    assert.match((await um('SELECT alerta FROM pedidos')).alerta, /mais de um pagamento/);
  } finally {
    consulta.mock.restore();
    Object.assign(env.mercadoPago, { token: '', segredoWebhook: '' });
  }
});

test('o CEP manda no endereço, mesmo com os campos alterados no navegador', async () => {
  const n = new Navegador();
  cepsDeTeste['30130000'] = { rua: 'Avenida Afonso Pena', bairro: '', cidade: 'Belo Horizonte', uf: 'MG' };
  try {
    assert.deepEqual((await n.abrir('/cep/30130000')).body, cepsDeTeste['30130000']);
    const { pedido } = await comprar(n, produto, { rua: 'Rua Trocada', bairro: 'Funcionários', cidade: 'Outra' });
    assert.deepEqual([pedido.rua, pedido.bairro, pedido.cidade], ['Avenida Afonso Pena', 'Funcionários', 'Belo Horizonte']);
  } finally { delete cepsDeTeste['30130000']; }
});

test('compra sem conta: aviso antes, sem etapas da entrega, e pode ser guardada na conta depois', async () => {
  const n = new Navegador(), { pedido, codigo } = await comprar(n, produto);
  assert.ok((await n.abrir(`/pedido/${codigo}`)).text.includes('Quer acompanhar a entrega?'));
  await pagamentos.simular(pedido, true);
  enviados.length = 0;
  await pedidos.mudarStatus(pedido.id, 'enviado', { autor: 'Equipe', rastreio: 'BR123' });
  assert.equal(enviados.length, 0, 'etapas da entrega são de quem tem conta');
  let pagina = (await n.abrir(`/pedido/${codigo}`)).text;
  assert.ok(!pagina.includes('BR123') && !pagina.includes('Andamento'));

  // Outra pessoa, com conta, não alcança nem toma o pedido.
  const outra = await criarCliente('outra@teste.com.br');
  await outra.abrir('/conta');
  assert.equal((await outra.enviar(`/pedido/${codigo}/vincular`)).status, 404);

  await n.abrir('/conta/cadastro');
  await n.enviar('/conta/cadastro', { nome: 'Cliente Novo', email: 'novo@teste.com.br', telefone: '31988887777', senha: SENHA, confirmar: SENHA, aceite: '1', voltar: `/pedido/${codigo}` });
  assert.equal(n.resposta.headers.location, `/pedido/${codigo}`);
  await n.abrir(`/pedido/${codigo}`);
  await n.enviar(`/pedido/${codigo}/vincular`);
  pagina = (await n.abrir(`/pedido/${codigo}`)).text;
  assert.ok(pagina.includes('BR123') && pagina.includes('Andamento'));
});

test('compra com conta: avisos no site e por e-mail em cada etapa', async () => {
  const n = await criarCliente(), { pedido, codigo } = await comprar(n, produto);
  assert.ok(!/avisos? novos?/.test((await n.abrir('/')).text), 'criar o pedido não gera aviso');
  await pagamentos.simular(pedido, true);
  enviados.length = 0;
  for (const s of ['em_separacao', 'enviado', 'entregue']) await pedidos.mudarStatus(pedido.id, s, { autor: 'Equipe' });
  await esperarEmails(enviados, 3);
  assert.deepEqual(enviados.map(e => e.assunto), [`Estamos separando o pedido ${codigo}`, `Seu pedido ${codigo} foi enviado`, `Pedido ${codigo} entregue`]);
  assert.match((await n.abrir('/')).text, /4 avisos novos/);
  assert.ok((await n.abrir('/conta/avisos')).text.includes('Seu pedido saiu para entrega'));
  assert.ok(!/avisos? novos?/.test((await n.abrir('/')).text), 'ler a página zera o contador');
});

test('conversa do pedido no WhatsApp leva pagamento, envio, endereço, produto e total', async () => {
  await Configuracao.salvar({ whatsapp: '34999990000' });
  const n = new Navegador(), { pedido, codigo } = await comprar(n, produto);
  const link = (await n.abrir(`/pedido/${codigo}`)).text.match(/href="(https:\/\/wa\.me\/5534999990000\?text=[^"]+)"[^>]*>[^<]*<svg.*?<\/svg>Falar sobre o pedido/)[1];
  const texto = decodeURIComponent(link.split('text=')[1]);
  for (const parte of [codigo, 'Camiseta', 'tamanho M', 'Pagamento: Pix', 'Envio: Entrega', 'Entrega: Rua A, 10', 'Frete: R$', `Total com frete: ${brl(pedido.total)}`]) assert.ok(texto.includes(parte), parte);
});

test('pedido só abre para o dono', async () => {
  const { codigo, pedido } = await comprar(new Navegador(), produto);
  const outro = new Navegador();
  assert.equal((await outro.abrir(`/pedido/${codigo}`)).status, 404);
  assert.equal((await outro.abrir(`/pedido/${codigo}?t=errado`)).status, 404);
  assert.equal((await outro.abrir(`/pedido/${codigo}?t=${pedido.token_acesso}`)).status, 302);
  assert.equal((await outro.abrir(`/pedido/${codigo}`)).status, 200);
});

test('avaliação só depois da entrega, uma vez, e passa por moderação', async () => {
  const n = await criarCliente(), { pedido } = await comprar(n, produto);
  const dados = { pedido_id: pedido.id, produto_id: produto.id, nota: 5, texto: 'Muito boa <script>alert(1)</script>' };
  assert.equal((await n.enviar('/conta/avaliar', dados)).status, 403);
  for (const s of ['pago', 'entregue']) await pedidos.mudarStatus(pedido.id, s, { autor: 'Teste' });
  assert.equal((await n.enviar('/conta/avaliar', dados)).status, 302);
  assert.equal((await n.enviar('/conta/avaliar', dados)).status, 403);
  assert.ok(!(await n.abrir('/avaliacoes')).text.includes('Muito boa'));
  await q("UPDATE avaliacoes SET status = 'aprovada'");
  const { text } = await n.abrir('/avaliacoes');
  assert.ok(text.includes('Muito boa &lt;script&gt;') && !text.includes('<script>alert'));
});

test('troca e devolução: repõe, baixa a peça nova e reembolsa sem passar do limite', async () => {
  const n = await criarCliente(), { pedido, codigo } = await comprar(n, produto, { quantidade: 3, forma: 'credito' });
  await n.enviar(`/pedido/${codigo}/simular`, { resultado: 'aprovar' });
  await pedidos.mudarStatus(pedido.id, 'entregue', { autor: 'Teste' });
  const item = await um('SELECT id FROM pedido_itens'), funcionario = { id: null, nome: 'Teste' };
  await n.abrir(`/pedido/${codigo}`);
  assert.equal((await n.enviar(`/pedido/${codigo}/devolucao`, { tipo: 'devolucao', motivo: 'Ficou grande', [`item_${item.id}`]: 4 })).status, 422);
  assert.equal((await n.enviar(`/pedido/${codigo}/devolucao`, { tipo: 'devolucao', motivo: 'Ficou grande', [`item_${item.id}`]: 2 })).status, 302);
  const d = await um('SELECT * FROM devolucoes');
  await pedidos.resolverDevolucao(d.id, { acao: 'aprovar', funcionario });
  await assert.rejects(pedidos.resolverDevolucao(d.id, { acao: 'concluir', reporEstoque: true, reembolso: 99999999, funcionario }), /maior/);
  assert.equal(await saldo(produto.variacaoId), 7, 'o erro desfaz a reposição');
  await pedidos.resolverDevolucao(d.id, { acao: 'concluir', reporEstoque: true, reembolso: 20000, funcionario });
  assert.equal(await saldo(produto.variacaoId), 9);
  assert.equal((await um('SELECT reembolsado FROM pagamentos')).reembolsado, 20000);
  await assert.rejects(pedidos.resolverDevolucao(d.id, { acao: 'concluir', reporEstoque: true, reembolso: 1, funcionario }), /já foi resolvida/);
  const ultima = await pedidos.solicitarDevolucao(pedido.id, { tipo: 'devolucao', motivo: 'x', itens: [{ itemId: item.id, quantidade: 1 }] });
  await pedidos.resolverDevolucao(ultima, { acao: 'aprovar', funcionario });
  await pedidos.resolverDevolucao(ultima, { acao: 'concluir', reporEstoque: false, reembolso: 0, funcionario });
  assert.equal((await um('SELECT status FROM pedidos')).status, 'devolvido');
});

test('status só muda na ordem permitida', async () => {
  const { pedido } = await comprar(new Navegador(), produto);
  await assert.rejects(pedidos.mudarStatus(pedido.id, 'entregue', { autor: 'T' }), /não pode passar/);
  await pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'T' });
  await assert.rejects(pedidos.mudarStatus(pedido.id, 'cancelado', { autor: 'T' }), /não pode passar/);
  assert.equal(await saldo(produto.variacaoId), 10);
});

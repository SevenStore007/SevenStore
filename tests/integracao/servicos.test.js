// E-mail, boleto, Melhor Envio, horários e entrega da loja. Nenhuma chamada sai para a internet.
import assert from 'node:assert/strict';
import { before, mock, test } from 'node:test';
import { comprar, Configuracao, criarCliente, criarFuncionario, criarProduto, entrarNoPainel, limpar, Navegador, q, um } from '../apoio.js';
import { env } from '../../src/config/env.js';
import * as Pedido from '../../src/models/Pedido.js';
import { enviados } from '../../src/services/email.js';
import { cepsDeTeste, cotar } from '../../src/services/frete.js';
import { conferirDominio, dominioDoRemetente } from '../../src/services/integracoes.js';
import * as mercadoPago from '../../src/services/mercadoPago.js';
import * as pagamentos from '../../src/services/pagamentos.js';
import * as pedidos from '../../src/services/pedidos.js';

const UBERLANDIA = '38400100', DIA = 864e5;
const LOJA = {
  razao_social: 'Seven Teste LTDA', cnpj: '11.222.333/0001-81', whatsapp: '34988887777', email: 'loja@teste.com.br', cep_origem: '38400000', melhor_envio_ativo: true,
  remetente_rua: 'Rua da Loja', remetente_numero: '7', remetente_bairro: 'Centro', remetente_cidade: 'Uberlândia', remetente_uf: 'MG'
};
let produto, dono, vendedor;
before(async () => {
  await limpar();
  produto = await criarProduto({ estoque: 50 });
  dono = await entrarNoPainel(await criarFuncionario('Proprietário', 'dona@teste.com.br'));
  vendedor = await entrarNoPainel(await criarFuncionario('Estoque', 'estoque@teste.com.br').catch(() => criarFuncionario('Vendedor', 'vendas@teste.com.br')));
});

/** Troca a internet por respostas prontas. Guarda o que foi enviado. */
function internet(responder) {
  const pedidos = [];
  const falso = mock.method(globalThis, 'fetch', async (url, opcoes = {}) => {
    const p = { url: String(url), corpo: opcoes.body && JSON.parse(opcoes.body) };
    pedidos.push(p);
    return responder(p);
  });
  return { pedidos, desligar: () => falso.mock.restore() };
}

test('entrega em Uberlândia já vem cadastrada, com taxa fixa de R$ 15 que não muda com o peso', async () => {
  const item = { preco_final: 10000, altura_cm: 5, largura_cm: 20, comprimento_cm: 30 }, cfg = { frete_gratis_acima: 0 };
  for (const [quantidade, peso_g] of [[1, 300], [10, 3000]]) {
    const { opcoes } = await cotar({ cep: UBERLANDIA, itens: [{ ...item, quantidade, peso_g }], cfg });
    assert.deepEqual(opcoes.map(o => [o.nome, o.valor, o.propria]), [['Entrega em Uberlândia', 1500, true]]);
  }
  assert.deepEqual((await cotar({ cep: '30130000', itens: [{ ...item, quantidade: 1, peso_g: 300 }], cfg })).opcoes, [], 'outra cidade não recebe');
});

test('luvas aparece em Acessórios', async () => {
  const r = await new Navegador().abrir('/categoria/acessorios/luvas');
  assert.equal(r.status, 200);
  assert.ok(r.text.includes('href="/categoria/acessorios/luvas"'));
});

test('horário de cada dia e link do rodapé: padrão pronto e mudança pelo painel', async () => {
  const visitante = new Navegador();
  let { text } = await visitante.abrir('/contato');
  for (const dia of ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo']) assert.ok(text.includes(`<span>${dia}:</span> <b>Aberto 24 horas</b>`), dia);
  assert.ok(text.includes('href="https://nex7step.vercel.app"'));

  await dono.abrir('/admin/configuracoes');
  assert.equal((await dono.enviar('/admin/configuracoes/loja', { feito_por_url: 'javascript:alert(1)' })).status, 422);
  assert.equal((await dono.enviar('/admin/configuracoes/loja', { horario_segunda: '09:00 às 18:00 <b>', horario_domingo: '', feito_por_url: 'https://outro.exemplo.com' })).status, 302);
  ({ text } = await visitante.abrir('/contato'));
  assert.ok(text.includes('<span>Segunda-feira:</span> <b>09:00 às 18:00 &lt;b&gt;</b>') && text.includes('<span>Domingo:</span> <b>Fechado</b>'));
  assert.ok(text.includes('href="https://outro.exemplo.com"'));
  await dono.enviar('/admin/configuracoes/loja', { feito_por_url: '' });
  ({ text } = await visitante.abrir('/contato'));
  assert.ok(text.includes('A preencher') && !text.includes('exemplo.com') && text.includes('Site feito pela'));
});

test('boleto só com a opção ligada, reserva até depois do vencimento e vai sozinho na página do Mercado Pago', async () => {
  const recusado = await comprar(new Navegador(), produto, { forma: 'boleto', cep: UBERLANDIA });
  assert.ok(!recusado.codigo, 'desligado, não cria pedido');
  assert.ok(!(await new Navegador().abrir('/')).text.includes('#barcode'));

  await Configuracao.salvar({ boleto_ativo: true, boleto_dias: 4 });
  const visitante = new Navegador(), { pedido } = await comprarEmUberlandia(visitante, 'boleto');
  assert.equal(pedido.forma_pagamento, 'boleto');
  assert.equal(pedido.desconto_pix, 0);
  assert.ok(Math.abs(new Date(pedido.reservado_ate) - Date.now() - 9 * DIA) < 60_000, '4 dias de prazo e 5 de compensação');

  const rede = internet(() => Response.json({ id: 'pref-1', init_point: 'https://www.mercadopago.com.br/x' }));
  try { await mercadoPago.criarCheckout(pedido, { parcelas: 6 }); } finally { rede.desligar(); }
  const { corpo } = rede.pedidos[0], excluidos = corpo.payment_methods.excluded_payment_types.map(t => t.id);
  assert.ok(!excluidos.includes('ticket') && ['credit_card', 'debit_card', 'bank_transfer'].every(t => excluidos.includes(t)));
  assert.ok(Math.abs(new Date(corpo.date_of_expiration) - Date.now() - 4 * DIA) < 60_000);
  assert.equal(corpo.items[0].unit_price, pedido.total / 100);

  const pagina = () => visitante.abrir(`/pedido/${pedido.codigo}`).then(r => r.text);
  await q("UPDATE pagamentos SET dados = '{\"url\":\"https://www.mercadopago.com.br/x\"}' WHERE pedido_id = ?", [pedido.id]);
  assert.match(await pagina(), /Gerar boleto/);
  await q('UPDATE pedidos SET reservado_ate = UTC_TIMESTAMP() + INTERVAL 2 DAY WHERE id = ?', [pedido.id]);
  assert.ok(/O boleto venceu/.test(await pagina()) && !/Gerar boleto/.test(await pagina()), 'vencido, o botão some e o pedido espera o banco');
  await pagamentos.simular(pedido, true);
  assert.equal((await Pedido.porId(pedido.id)).status, 'pago');
});

test('cancelar fecha a página de pagamento, e cupom reaproveitado gera alerta se o dinheiro chegar mesmo assim', async () => {
  await q("INSERT INTO cupons (codigo, tipo, valor, limite_uso) VALUES ('UNICO', 'percentual', 10, 1)");
  const { pedido } = await comprarEmUberlandia(new Navegador(), 'boleto', undefined, 'UNICO');
  assert.ok(pedido.desconto_cupom > 0);
  await q("UPDATE pagamentos SET provedor = 'mercadopago', provedor_id = 'pref-77' WHERE pedido_id = ?", [pedido.id]);
  const rede = internet(() => Response.json({ id: 'pref-77' }));
  try { await pedidos.cancelarPeloCliente(pedido.id); } finally { rede.desligar(); }
  assert.ok(rede.pedidos[0].url.endsWith('/checkout/preferences/pref-77') && new Date(rede.pedidos[0].corpo.expiration_date_to) <= new Date(Date.now() + 1000));
  const outro = await comprarEmUberlandia(new Navegador(), 'pix', undefined, 'UNICO');
  assert.ok(outro.pedido.desconto_cupom > 0);
  await pedidos.confirmarPagamento(pedido.id);
  const pago = await Pedido.porId(pedido.id);
  assert.deepEqual([pago.status, /cupom que já foi usado/.test(pago.alerta)], ['pago', true]);
});

const comprarEmUberlandia = async (n, forma, frete, cupom) => {
  cepsDeTeste[UBERLANDIA] = { rua: 'Avenida Floriano Peixoto', bairro: 'Centro', cidade: 'Uberlândia', uf: 'MG' };
  await n.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 2 });
  await n.enviar('/carrinho/frete', { cep: UBERLANDIA });
  if (cupom) await n.enviar('/carrinho/cupom', { codigo: cupom });
  const dados = { nome: 'Cliente Teste', email: 'cliente@teste.com.br', telefone: '34988887777', cep: UBERLANDIA, rua: 'x', numero: '10', bairro: 'x', cidade: 'x', uf: 'MG', forma };
  await n.abrir('/checkout');
  await n.enviar('/checkout', { ...dados, frete });
  const r = await n.enviar('/checkout', { ...dados, acao: 'confirmar', chave: n.campo('chave'), total: n.campo('total'), frete: frete || n.resposta.text.match(/value="(regra-\d+)"/)?.[1] });
  const codigo = r.headers.location?.split('/').pop();
  return { r, codigo, pedido: codigo && await um('SELECT * FROM pedidos WHERE codigo = ?', [codigo]) };
};

test('Melhor Envio: cota, leva o pedido pago ao carrinho uma vez só e traz o rastreio', async () => {
  await Configuracao.salvar(LOJA);
  env.melhorEnvio.token = 'teste';
  let carrinho = () => Response.json({ id: 'a1b2-etiqueta' }), situacao = { status: 'pending', tracking: null };
  const rede = internet(({ url }) => url.endsWith('/calculate') ? Response.json([{ id: 2, name: 'SEDEX', price: '30.00', company: { name: 'Correios' }, delivery_range: { min: 1, max: 2 } }, { id: 9, name: 'X', error: 'não atende' }])
    : url.endsWith('/cart') ? carrinho() : Response.json({ 'a1b2-etiqueta': situacao }));
  const noCarrinho = () => rede.pedidos.filter(p => p.url.endsWith('/cart'));
  try {
    const { pedido } = await comprarEmUberlandia(new Navegador(), 'credito', 'me-2');
    assert.deepEqual([pedido.frete_servico, pedido.frete_servico_id, pedido.frete], ['Correios SEDEX', 2, 3000]);
    const url = `/admin/pedidos/${pedido.id}`, levar = dados => dono.enviar(`${url}/etiqueta`, { cpf: '529.982.247-25', ...dados });
    assert.equal((await levar()).status, 409, 'antes do pagamento');
    await pagamentos.simular(pedido, true);
    assert.ok((await dono.abrir(url)).text.includes('Levar ao carrinho do Melhor Envio'));
    assert.equal((await levar({ cpf: '111.111.111-11' })).status, 422);
    assert.equal((await levar({ chave_nota: '123' })).status, 422);
    assert.equal(noCarrinho().length, 0);

    carrinho = () => Response.json({ message: 'The given data was invalid.', errors: { 'to.phone': ['O telefone é inválido.'] } }, { status: 422 });
    const falha = await levar();
    assert.ok(falha.status === 502 && falha.text.includes('O telefone é inválido.'));
    assert.equal((await Pedido.porId(pedido.id)).melhor_envio_id, null);

    carrinho = () => Response.json({ id: 'a1b2-etiqueta' });
    const etiquetas = await import('../../src/services/etiquetas.js'), cfg = await Configuracao.carregar(), dados = { cpf: '52998224725' };
    const juntas = await Promise.allSettled([1, 2, 3].map(() => etiquetas.levarAoCarrinho(pedido.id, dados, cfg)));
    assert.equal(juntas.filter(r => r.status === 'fulfilled').length, 1, 'três cliques juntos, uma etiqueta');
    assert.equal((await levar()).status, 409, 'depois de criada, não duplica');
    assert.equal(noCarrinho().length, 2);
    const { corpo } = noCarrinho()[1];
    assert.equal(corpo.service, 2);
    assert.deepEqual([corpo.from.company_document, corpo.from.postal_code, corpo.to.document, corpo.to.city], ['11222333000181', '38400000', '52998224725', 'Uberlândia']);
    assert.deepEqual(corpo.products, [{ name: 'Camiseta', quantity: 2, unitary_value: 100 }]);
    assert.deepEqual([corpo.volumes.length, corpo.volumes[0].weight, corpo.options.insurance_value, corpo.options.non_commercial], [1, 0.6, 200, true]);
    const gravado = JSON.stringify([await q('SELECT * FROM pedidos'), await q('SELECT * FROM auditoria')]);
    assert.ok(!gravado.includes('52998224725') && !gravado.includes('529.982'), 'CPF não fica gravado');

    situacao = { status: 'posted', tracking: 'ME123456789BR' };
    await dono.enviar(`${url}/etiqueta/atualizar`);
    assert.ok((await dono.abrir(url)).text.includes('ME123456789BR'));
    situacao = { status: 'canceled' };
    await dono.enviar(`${url}/etiqueta/atualizar`);
    assert.equal((await Pedido.porId(pedido.id)).melhor_envio_id, null, 'cancelada lá, pode refazer');
  } finally {
    rede.desligar();
    env.melhorEnvio.token = '';
    await Configuracao.salvar({ melhor_envio_ativo: false });
  }
});

test('tela de integrações: só quem configura a loja testa, e o teste não mostra segredos', async () => {
  assert.equal((await vendedor.abrir('/admin/configuracoes?secao=integracoes')).status, 403);
  assert.equal((await vendedor.enviar('/admin/configuracoes/integracoes/email', { para: 'x@y.com' })).status, 403);
  const pagina = await dono.abrir('/admin/configuracoes?secao=integracoes');
  assert.ok(pagina.status === 200 && ['E-mail', 'Domínio do e-mail', 'Mercado Pago', 'Melhor Envio'].every(t => pagina.text.includes(t)));

  enviados.length = 0;
  assert.equal((await dono.enviar('/admin/configuracoes/integracoes/email', { para: 'sem-arroba' })).status, 422);
  assert.equal((await dono.enviar('/admin/configuracoes/integracoes/email', { para: 'eu@teste.com.br' })).status, 200);
  assert.deepEqual([enviados.length, enviados[0].para, enviados[0].replyTo], [1, 'eu@teste.com.br', 'loja@teste.com.br']);
  assert.equal((await dono.enviar('/admin/configuracoes/integracoes/constructor')).status, 404);

  env.mercadoPago.token = 'APP_USR-segredo-da-loja';
  let rede = internet(() => Response.json([{ payment_type_id: 'bank_transfer', status: 'active' }, { payment_type_id: 'ticket', status: 'deactive' }]));
  try {
    const { text } = await dono.enviar('/admin/configuracoes/integracoes/mercadopago');
    assert.ok(text.includes('Pix: disponível') && text.includes('Boleto: não aparece') && !text.includes('segredo-da-loja'));
    rede.desligar();
    rede = internet(() => Response.json({ message: 'invalid token' }, { status: 401 }));
    assert.ok((await dono.enviar('/admin/configuracoes/integracoes/mercadopago')).text.includes('recusou a chave'));
  } finally { rede.desligar(); env.mercadoPago.token = ''; }

  env.melhorEnvio.token = 'token-secreto';
  rede = internet(() => Response.json({ message: 'Unauthenticated.' }, { status: 401 }));
  try {
    const { text } = await dono.enviar('/admin/configuracoes/integracoes/melhorenvio');
    assert.ok(text.includes('recusou o token') && !text.includes('token-secreto'));
  } finally { rede.desligar(); env.melhorEnvio.token = ''; }
});

test('conferência de SPF, DKIM e DMARC', async () => {
  const dns = (txt, mx = []) => ({
    resolveTxt: async nome => { if (txt[nome]) return txt[nome].map(t => [t.slice(0, 20), t.slice(20)]); throw Object.assign(new Error('x'), { code: 'ENOTFOUND' }); },
    resolveMx: async () => mx
  });
  const resultado = async (...a) => (await conferirDominio('loja.com.br', dns(...a))).map(l => l.ok);
  assert.deepEqual(await resultado({}), [false, false, false, false]);
  assert.deepEqual(await resultado({ 'send.loja.com.br': ['v=spf1 include:amazonses.com ~all'], 'resend._domainkey.loja.com.br': ['p=MIGfMA0GCSqGSIb3DQEBAQUAA4'], '_dmarc.loja.com.br': ['v=DMARC1; p=none;'] }, [{ exchange: 'mx' }]), [true, true, true, true]);
  assert.deepEqual((await resultado({ 'loja.com.br': ['v=spf1 a ~all', 'v=spf1 b ~all'], 'brevo1._domainkey.loja.com.br': ['v=DKIM1; p='] })).slice(0, 2), [false, false], 'SPF repetido e chave vazia não valem');
  assert.equal(dominioDoRemetente('Seven <contato@Loja.com.br>'), 'loja.com.br');
  assert.match((await conferirDominio('gmail.com', dns({})))[0].texto, /domínio da loja/);
});

test('todo aviso ao cliente sai com o e-mail da loja para resposta', async () => {
  enviados.length = 0;
  await criarCliente('nova@teste.com.br');
  await new Promise(r => setTimeout(r, 100));
  assert.ok(enviados.length && enviados.every(e => e.replyTo === 'loja@teste.com.br'));
});

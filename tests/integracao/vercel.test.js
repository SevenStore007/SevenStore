// O site como ele roda na Vercel: sem disco, com imagens e limites no banco e rotinas junto com as visitas.
process.env.VERCEL = '1';
process.env.VERCEL_URL = 'seven-previa.vercel.app';
process.env.APP_URL = 'http://localhost:3000';
process.env.CRON_SECRET = 'segredo-do-agendador-para-testes-123';

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { before, test } from 'node:test';
import sharp from 'sharp';

const { app, comprar, criarFrete, criarFuncionario, criarProduto, entrarNoPainel, limpar, Navegador, q, saldo, um } = await import('../apoio.js');
const Campanha = await import('../../src/models/Campanha.js'), Conteudo = await import('../../src/models/Conteudo.js');
const { enviados } = await import('../../src/services/email.js');
const { controle } = await import('../../src/middlewares/limites.js');
const { env } = await import('../../src/config/env.js');
const { default: supertest } = await import('supertest');
const agendador = segredo => supertest(app).get('/tarefas').set('Authorization', `Bearer ${segredo}`);
/** Faz de conta que as rotinas rodaram há muito tempo. */
const vencerTarefas = () => q("UPDATE tarefas SET rodou_em = '2020-01-01'");

let produto;
before(async () => {
  await limpar();
  produto = await criarProduto();
  await criarFrete();
});

test('foto enviada fica no banco, é servida com cache e some ao ser removida', async () => {
  const n = await entrarNoPainel(await criarFuncionario('Proprietário', 'dona@teste.com.br')), url = `/admin/produtos/${produto.id}`;
  await n.abrir(url);
  const foto = await sharp({ create: { width: 900, height: 900, channels: 3, background: '#333' } }).jpeg().toBuffer();
  const enviar = arquivo => n.agente.post(`${url}/imagens`).set('Accept', 'text/html').field('_csrf', n.token).attach('imagens', arquivo, 'a.jpg');
  assert.equal((await enviar(foto)).status, 302);
  const { id, arquivo } = await um('SELECT id, arquivo FROM produto_imagens WHERE produto_id = ?', [produto.id]);
  assert.equal((await um('SELECT COUNT(*) AS n FROM midias WHERE nome LIKE ?', [`${arquivo}-%`])).n, 3);
  assert.ok(!existsSync(path.join(env.storage, 'midia', `${arquivo}-480.webp`)), 'nada no disco');

  const r = await supertest(app).get(`/midia/${arquivo}-480.webp`);
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-type'], 'image/webp');
  assert.match(r.headers['cache-control'], /immutable/);
  assert.ok(!r.headers['set-cookie'], 'imagem em cache não leva cookie');
  assert.equal((await sharp(r.body).metadata()).width, 480);
  for (const ruim of ['/midia/..%2f.env', `/midia/${arquivo}-480.webp'--`, `/midia/${'0'.repeat(24)}-480.webp`]) assert.equal((await supertest(app).get(ruim)).status, 404, ruim);

  assert.equal((await enviar(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('<?php')]))).status, 422, 'arquivo quebrado');
  assert.equal((await um('SELECT COUNT(*) AS n FROM midias')).n, 3);
  await n.abrir(url);
  assert.equal((await n.enviar(`${url}/imagens/remover`, { imagem_id: id })).status, 302);
  assert.equal((await um('SELECT COUNT(*) AS n FROM midias')).n, 0);
});

test('limite de tentativas é contado no banco', async () => {
  controle.ativo = true;
  try {
    const n = new Navegador();
    await n.abrir('/conta/entrar');
    let ultima;
    for (let i = 0; i < 9; i++) ultima = await n.enviar('/conta/entrar', { email: 'ninguem@teste.com.br', senha: 'errada-errada' });
    assert.equal(ultima.status, 429);
    assert.ok((await um('SELECT MAX(contagem) AS n FROM limites')).n >= 9);
    await q('UPDATE limites SET expira_em = UTC_TIMESTAMP() - INTERVAL 1 MINUTE');
    assert.notEqual((await n.enviar('/conta/entrar', { email: 'ninguem@teste.com.br', senha: 'errada-errada' })).status, 429, 'libera quando o prazo passa');
  } finally { controle.ativo = false; }
});

test('agendador só entra com o segredo e cancela pedido vencido, devolvendo o estoque', async () => {
  const antes = await saldo(produto.variacaoId);
  const { pedido } = await comprar(new Navegador(), produto);
  assert.equal(await saldo(produto.variacaoId), antes - 1);
  await q('UPDATE pedidos SET reservado_ate = UTC_TIMESTAMP() - INTERVAL 1 HOUR WHERE id = ?', [pedido.id]);

  await vencerTarefas();
  assert.equal((await supertest(app).get('/tarefas')).status, 401);
  assert.equal((await agendador('outro')).status, 401);
  assert.equal(await saldo(produto.variacaoId), antes - 1);

  const respostas = await Promise.all(Array.from({ length: 4 }, () => agendador(process.env.CRON_SECRET)));
  assert.ok(respostas.every(r => r.status === 200));
  assert.equal((await um('SELECT status FROM pedidos WHERE id = ?', [pedido.id])).status, 'cancelado');
  assert.equal(await saldo(produto.variacaoId), antes, 'devolvido uma vez só');
});

test('promoção para muita gente sai inteira em uma chamada, sem repetir', async () => {
  for (let i = 0; i < 45; i++) await Conteudo.inscrever({ nome: `Pessoa ${i}`, email: `p${i}@novidades.com.br`, whatsapp: null });
  const { id } = await um('SELECT id FROM funcionarios LIMIT 1');
  await Campanha.criar({ assunto: 'Chegou', mensagem: 'Oi, {nome}', cupom: null, link: null, por_email: true }, id);
  enviados.length = 0;
  await vencerTarefas();
  await Promise.all([agendador(process.env.CRON_SECRET), agendador(process.env.CRON_SECRET)]);
  assert.equal(enviados.length, 45);
  assert.equal(new Set(enviados.map(e => e.para)).size, 45);
});

test('formulário vale no domínio da loja, com ou sem www, e no endereço da prévia, e em nenhum outro', async () => {
  const n = new Navegador();
  await n.abrir('/');
  const enviar = origem => n.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade: 1 }, { origem });
  assert.equal((await enviar('https://seven-previa.vercel.app')).status, 302);
  assert.equal((await enviar('http://localhost:3000')).status, 302);
  assert.equal((await enviar('http://www.localhost:3000')).status, 302);
  assert.equal((await enviar('https://outra-loja.vercel.app')).status, 403);
});

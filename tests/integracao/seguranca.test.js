import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import supertest from 'supertest';
import { app, comprar, Configuracao, criarCliente, criarFrete, criarProduto, limpar, Navegador, q, SENHA, um } from '../apoio.js';
import { controle } from '../../src/middlewares/limites.js';
import { enviados } from '../../src/services/email.js';
import * as pedidos from '../../src/services/pedidos.js';

let produto;
before(async () => { await limpar(); produto = await criarProduto(); await criarFrete(); });
const esperar = async fn => { for (let i = 0; i < 40; i++) { const r = fn(); if (r) return r; await new Promise(ok => setTimeout(ok, 25)); } throw new Error('Não aconteceu a tempo.'); };

test('SQL injection vira texto comum na busca, nos filtros e no login', async () => {
  const n = new Navegador();
  for (const x of ["' OR 1=1 -- ", "'; DROP TABLE produtos; --", "%' UNION SELECT senha_hash FROM funcionarios -- ", '%', '_', '\\']) {
    const r = await n.abrir(`/busca?q=${encodeURIComponent(x)}`);
    assert.equal(r.status, 200);
    assert.ok(!r.text.includes('/produto/camiseta"'), x);
    assert.equal((await n.enviar('/conta/entrar', { email: x, senha: x })).status, 422);
  }
  for (const url of ["/produtos?ordem=preco;DROP TABLE x&pagina=1' OR '1", "/produtos?cor=preto' OR 1=1&tamanho[]=x&de=abc&pagina=-5", "/categoria/camisas' OR '1'='1", '/produto/x%27%20OR%201=1']) assert.ok([200, 404].includes((await n.abrir(url)).status), url);
  assert.ok(await um('SELECT id FROM produtos'));
});

test('XSS: o que a pessoa digita é escapado', async () => {
  const n = new Navegador(), x = '"><img src=x onerror=alert(1)>';
  assert.ok(!(await n.abrir(`/busca?q=${encodeURIComponent(x)}`)).text.includes('<img src=x'));
  assert.ok(!(await n.enviar('/contato', { nome: x, email: 'x', mensagem: x, assunto: x })).text.includes('<img src=x'));
});

test('CSRF: sem token, com token de outra pessoa ou de outra origem, nada passa', async () => {
  const contar = async () => (await um('SELECT COUNT(*) AS n FROM mensagens')).n;
  const dados = { nome: 'Maria', email: 'a@b.com.br', assunto: 'Outro assunto', mensagem: 'Mensagem de teste.' };
  assert.equal((await supertest(app).post('/contato').type('form').send(dados)).status, 403);
  const a = new Navegador(), b = new Navegador();
  await a.abrir('/contato'); await b.abrir('/contato');
  assert.equal((await b.enviar('/contato', { ...dados, _csrf: a.token })).status, 403);
  await a.abrir('/contato');
  assert.equal((await a.enviar('/contato', dados, { origem: 'https://site-mau.com' })).status, 403);
  assert.equal(await contar(), 0);
  await a.abrir('/contato');
  assert.equal((await a.enviar('/contato', dados)).status, 302);
  assert.equal(await contar(), 1);
});

test('cabeçalhos de segurança e cookies', async () => {
  const r = await supertest(app).get('/contato'), h = r.headers;
  assert.match(h['content-security-policy'], /default-src 'none'/);
  assert.ok(!/unsafe/.test(h['content-security-policy']));
  assert.equal(h['x-content-type-options'], 'nosniff');
  assert.equal(h['x-frame-options'], 'DENY');
  assert.equal(h['x-powered-by'], undefined);
  assert.ok(h['set-cookie'].every(c => /HttpOnly/.test(c) && /SameSite/.test(c)));
  assert.ok(!/<script>|<style|\sstyle="|\son\w+="/.test(r.text), 'sem código embutido na página');
});

test('conta: cadastro, sessão nova ao entrar, senha errada e saída', async () => {
  const n = await criarCliente('ana@teste.com.br');
  const { senha_hash } = await um("SELECT senha_hash FROM clientes WHERE email = 'ana@teste.com.br'");
  assert.match(senha_hash, /^\$argon2id\$/);
  await n.enviar('/conta/sair');
  assert.equal((await n.abrir('/conta')).status, 302);
  await n.abrir('/conta/entrar');
  assert.equal((await n.enviar('/conta/entrar', { email: 'ana@teste.com.br', senha: 'errada-errada' })).status, 401);
  const certo = await n.enviar('/conta/entrar', { email: 'ana@teste.com.br', senha: SENHA, voltar: '//site-mau.com' });
  assert.equal(certo.headers.location, '/conta');
  assert.ok(certo.headers['set-cookie'].some(c => c.startsWith('seven=')));
  const [sessao] = await q("SELECT id FROM sessoes WHERE area = 'loja' AND usuario_id IS NOT NULL");
  assert.match(sessao.id, /^[a-f0-9]{64}$/, 'o banco guarda só o hash da sessão');
});

test('termos: aceite no cadastro e na entrada, pedido de novo quando o texto muda', async () => {
  for (const nome of ['termos', 'privacidade', 'frete', 'trocas-e-devolucoes']) {
    const { status, text } = await supertest(app).get(`/politicas/${nome}`);
    assert.equal(status, 200);
    assert.ok(!/\{\w+\}|undefined/.test(text.split('<main')[1].split('</main')[0]), `${nome} sem campo solto`);
  }
  const dados = { nome: 'Bia Teste', email: 'bia@teste.com.br', telefone: '31988887777', senha: SENHA, confirmar: SENHA }, n = new Navegador();
  await n.abrir('/conta/cadastro');
  assert.equal((await n.enviar('/conta/cadastro', dados)).status, 422);
  assert.equal((await n.enviar('/conta/cadastro', { ...dados, aceite: '1', novidades: '1' })).status, 302);
  assert.ok(await um("SELECT id FROM novidades WHERE email = 'bia@teste.com.br'"), 'novidades só com a caixa marcada');
  const { termos_versao: primeira } = await um("SELECT termos_versao FROM clientes WHERE email = 'bia@teste.com.br'");
  assert.match(primeira, /^[a-f0-9]{12}$/);
  await n.abrir('/conta');
  await n.enviar('/conta/sair');

  assert.ok(!(await n.abrir('/conta/entrar')).text.includes('name="aceite"'), 'quem já aceitou não vê a caixa');
  await Configuracao.salvar({ politica_termos: '## Termos novos' });
  assert.ok((await n.abrir('/conta/entrar')).text.includes('name="aceite"'));
  assert.equal((await n.enviar('/conta/entrar', { email: dados.email, senha: SENHA })).status, 422);
  assert.equal((await n.enviar('/conta/entrar', { email: dados.email, senha: SENHA, aceite: '1' })).status, 302);
  assert.notEqual((await um("SELECT termos_versao FROM clientes WHERE email = 'bia@teste.com.br'")).termos_versao, primeira);
  await Configuracao.salvar({ politica_termos: '' });
});

test('recuperação de senha: link de uso único, que derruba as sessões', async () => {
  const n = await criarCliente('bia@teste.com.br'), outro = new Navegador();
  enviados.length = 0;
  const existe = await outro.enviar('/conta/esqueci', { email: 'bia@teste.com.br' });
  const m = await esperar(() => enviados.find(e => e.assunto === 'Redefinir sua senha'));
  const naoExiste = await outro.enviar('/conta/esqueci', { email: 'ninguem@teste.com.br' });
  const semToken = t => t.replace(/value="[\w-]{43}"/g, '');
  assert.equal(semToken(existe.text), semToken(naoExiste.text), 'a resposta não revela quem tem conta');
  const token = JSON.stringify(m).match(/token=([\w-]+)/)[1];
  assert.equal(await um('SELECT hash FROM tokens WHERE hash = ?', [token]), null, 'o token não fica legível no banco');
  await outro.abrir(`/conta/redefinir?token=${token}`);
  assert.equal((await outro.enviar('/conta/redefinir', { token, senha: 'outra-senha-boa-9', confirmar: 'outra-senha-boa-9' })).status, 302);
  assert.equal((await outro.enviar('/conta/redefinir', { token, senha: 'mais-uma-senha-9', confirmar: 'mais-uma-senha-9' })).status, 410);
  assert.equal((await n.abrir('/conta')).status, 302);
});

test('um cliente não alcança dados de outro', async () => {
  const a = await criarCliente('dono@teste.com.br'), b = await criarCliente('curioso@teste.com.br');
  await a.enviar('/conta/enderecos/novo', { apelido: 'Casa', cep: '30130000', rua: 'Rua Secreta', numero: '1', bairro: 'Centro', cidade: 'BH', uf: 'MG' });
  const { id } = await um("SELECT id FROM enderecos WHERE rua = 'Rua Secreta'");
  assert.equal((await b.abrir(`/conta/enderecos/${id}`)).status, 404);
  assert.equal((await b.enviar(`/conta/enderecos/${id}/remover`)).status, 404);
  assert.ok(await um('SELECT id FROM enderecos WHERE id = ?', [id]));
});

test('conta aberta com o e-mail de outra pessoa não mostra nem apaga os dados dela', async () => {
  const vitima = new Navegador(), alvo = 'vitima@teste.com.br';
  await vitima.abrir('/');
  await vitima.enviar('/novidades', { nome: 'Nome Secreto', whatsapp: '31977776666', email: alvo, consentimento: '1' });
  assert.ok(await um('SELECT id FROM novidades WHERE email = ?', [alvo]));
  enviados.length = 0;
  const golpista = await criarCliente(alvo);
  const dados = async () => JSON.stringify((await golpista.agente.get('/conta/meus-dados.json')).body);
  assert.ok(!/Nome Secreto|31977776666/.test(await dados()));

  const token = JSON.stringify(await esperar(() => enviados.find(e => e.assunto === 'Confirme o seu e-mail'))).match(/token=([\w-]+)/)[1];
  assert.match((await vitima.abrir(`/conta/confirmar-email?token=${token}`)).headers.location, /entrar/, 'o link sozinho não confirma');
  const outra = await criarCliente('outra-conta@teste.com.br');
  await outra.abrir(`/conta/confirmar-email?token=${token}`);
  assert.equal((await um('SELECT COUNT(*) AS n FROM clientes WHERE email_confirmado_em IS NOT NULL AND email IN (?, ?)', [alvo, 'outra-conta@teste.com.br'])).n, 0);

  await golpista.abrir('/conta/dados');
  await golpista.enviar('/conta/excluir', { senha_atual: SENHA });
  assert.ok(await um('SELECT id FROM novidades WHERE email = ?', [alvo]), 'a inscrição da vítima continua');

  enviados.length = 0;
  const dono = await criarCliente(alvo);
  const certo = JSON.stringify(await esperar(() => enviados.find(e => e.assunto === 'Confirme o seu e-mail'))).match(/token=([\w-]+)/)[1];
  await dono.abrir(`/conta/confirmar-email?token=${certo}`);
  assert.ok(JSON.stringify((await dono.agente.get('/conta/meus-dados.json')).body).includes('Nome Secreto'));
});

test('LGPD: baixar e excluir os próprios dados', async () => {
  const n = await criarCliente('lgpd@teste.com.br'), { pedido } = await comprar(n, produto);
  const { body } = await n.agente.get('/conta/meus-dados.json');
  assert.equal(body.cadastro.email, 'lgpd@teste.com.br');
  assert.ok(!JSON.stringify(body).includes('argon2'));
  assert.equal((await n.enviar('/conta/excluir', { senha_atual: SENHA })).status, 409, 'com pedido em andamento, não');
  for (const s of ['pago', 'entregue']) await pedidos.mudarStatus(pedido.id, s, { autor: 'Teste' });
  await n.abrir('/conta/dados');
  assert.equal((await n.enviar('/conta/excluir', { senha_atual: 'errada-errada' })).status, 422);
  assert.equal((await n.enviar('/conta/excluir', { senha_atual: SENHA })).status, 302);
  const p = await um('SELECT nome, email, telefone, rua, total FROM pedidos WHERE id = ?', [pedido.id]);
  assert.deepEqual([p.nome, p.email, p.telefone, p.rua, p.total], ['Cliente removido', null, null, null, pedido.total]);
});

test('limite de tentativas', async () => {
  controle.ativo = true;
  try {
    const n = new Navegador();
    await n.abrir('/conta/entrar');
    const status = [];
    for (let i = 0; i < 10; i++) status.push((await n.enviar('/conta/entrar', { email: 'alvo@teste.com.br', senha: `tentativa-${i}` })).status);
    assert.deepEqual(status.slice(0, 8), Array(8).fill(401));
    assert.deepEqual(status.slice(8), [429, 429]);
  } finally { controle.ativo = false; }
});

test('robô que preenche o campo escondido não grava nada', async () => {
  const n = new Navegador(), antes = (await um('SELECT COUNT(*) AS n FROM mensagens')).n;
  assert.equal((await n.enviar('/contato', { nome: 'Robô', email: 'r@r.com', assunto: 'Outro assunto', mensagem: 'compre agora mesmo', site: 'http://x' })).status, 302);
  assert.equal((await um('SELECT COUNT(*) AS n FROM mensagens')).n, antes);
});

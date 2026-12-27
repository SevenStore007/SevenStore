// Com o banco desligado, o visitante recebe uma página de erro e o servidor continua de pé.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
process.env.NODE_ENV = 'test';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.DB_NAME = 'seven_store_test';
process.env.DB_USER ||= 'seven';
process.env.DB_PASSWORD ||= 'seven_dev';
process.env.STORAGE_DIR ||= './storage/teste';

const { sign: assinar } = (await import('cookie-signature')).default;
const { default: supertest } = await import('supertest');
const { criarApp } = await import('../../src/app.js');
const { env } = await import('../../src/config/env.js');
const { pool } = await import('../../src/config/db.js');
after(() => pool.end());

test('banco fora do ar: página de erro em todas as áreas, sem derrubar o servidor', async () => {
  const app = criarApp(), id = `s:${assinar('visitante', env.segredoSessao)}`;
  const comSessao = `seven=${encodeURIComponent(id)}; seven-painel=${encodeURIComponent(id)}`;
  for (const [cookie, urls] of [['', ['/', '/produtos', '/carrinho', '/saude']], [comSessao, ['/', '/produtos', '/carrinho', '/conta', '/admin', '/admin/entrar']]])
    for (const url of urls) {
      const r = await supertest(app).get(url).set('Accept', 'text/html').set('Cookie', cookie).timeout(4000);
      assert.equal(r.status, 500, url);
      assert.match(r.text, /Algo deu errado do nosso lado/, url);
      assert.doesNotMatch(r.text, /ECONNREFUSED|node_modules/, url);
    }
});

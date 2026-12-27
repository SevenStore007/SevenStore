// Como o site se configura em cada lugar. Cada caso roda em um processo separado, só com as variáveis dele.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const SEGREDOS = { APP_KEY: 'a'.repeat(43), SESSION_SECRET: 'b'.repeat(43), CRON_SECRET: 'c'.repeat(43) };
const NA_VERCEL = { ...SEGREDOS, VERCEL: '1', VERCEL_ENV: 'production', VERCEL_URL: 'seven-abc123.vercel.app', VERCEL_PROJECT_PRODUCTION_URL: 'seven.vercel.app' };
// Fora da pasta do projeto, para o .env deste computador não entrar no teste.
const rodar = (args, variaveis) => spawnSync(process.execPath, args, { cwd: os.tmpdir(), env: { PATH: process.env.PATH, ...variaveis }, encoding: 'utf8' });

function configurar(variaveis) {
  const codigo = `const { env } = await import(${JSON.stringify(pathToFileURL(path.join(RAIZ, 'src/config/env.js')).href)}); console.log(JSON.stringify(env));`;
  const r = rodar(['--input-type=module', '-e', codigo], variaveis);
  return r.status === 0 ? JSON.parse(r.stdout) : { erro: r.stderr };
}

test('na Vercel é sempre produção, mesmo que ela não informe NODE_ENV', () => {
  assert.equal(configurar(NA_VERCEL).producao, true);
  assert.equal(configurar({ ...NA_VERCEL, VERCEL_ENV: 'preview' }).producao, true);
  assert.equal(configurar(SEGREDOS).producao, false, 'no computador continua sendo desenvolvimento');
});

test('endereço da loja: o informado, ou o da Vercel; com e sem www são a mesma loja', () => {
  assert.equal(configurar(NA_VERCEL).url, 'https://seven.vercel.app');
  const semWww = configurar({ ...NA_VERCEL, APP_URL: ' https://loja.com.br/ ' }), comWww = configurar({ ...NA_VERCEL, APP_URL: 'https://www.loja.com.br' });
  assert.equal(semWww.url, 'https://loja.com.br');
  assert.deepEqual(semWww.enderecos, ['https://loja.com.br', 'https://www.loja.com.br']);
  assert.deepEqual(comWww.enderecos, ['https://www.loja.com.br', 'https://loja.com.br']);
  assert.ok(semWww.origens.includes('https://seven-abc123.vercel.app'));
  for (const APP_URL of ['loja.com.br', 'http://loja.com.br']) assert.match(configurar({ ...NA_VERCEL, APP_URL }).erro, /APP_URL precisa ser o endereço completo/, APP_URL);
});

test('conexão cifrada liga sozinha no TiDB Cloud', () => {
  assert.ok(configurar({ ...NA_VERCEL, DB_HOST: 'gateway01.us-east-1.prod.aws.tidbcloud.com' }).db.ssl);
  assert.equal(configurar({ ...SEGREDOS, DB_HOST: '127.0.0.1' }).db.ssl, undefined);
});

test('publicação para com uma mensagem clara quando falta uma variável', () => {
  const publicar = variaveis => rodar([path.join(RAIZ, 'scripts/publicar.js')], variaveis);
  const semBanco = publicar(NA_VERCEL);
  assert.equal(semBanco.status, 1);
  assert.match(semBanco.stderr, /Faltam variáveis na Vercel: DB_HOST, DB_USER, DB_PASSWORD/);
  const meioPagamento = publicar({ ...NA_VERCEL, DB_HOST: '127.0.0.1', DB_PORT: '1', DB_USER: 'x', DB_PASSWORD: 'y', NODEJS_HELPERS: '0', MERCADOPAGO_ACCESS_TOKEN: 'z' });
  assert.equal(meioPagamento.status, 1);
  assert.match(meioPagamento.stderr, /Defina MERCADOPAGO_WEBHOOK_SECRET/);
  assert.doesNotMatch(meioPagamento.stderr, /node_modules|at file:/, 'sem código na mensagem');
  const previa = publicar({ ...NA_VERCEL, VERCEL_ENV: 'preview' });
  assert.equal(previa.status, 0);
  assert.match(previa.stdout, /não foi alterada/);
});

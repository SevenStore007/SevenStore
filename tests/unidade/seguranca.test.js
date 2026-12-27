process.env.NODE_ENV = 'test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
const { cifrar, conferirSenha, decifrar, hashSenha } = await import('../../src/utils/cripto.js');
const { codigoDoPasso, passoAtual, verificarTotp } = await import('../../src/utils/totp.js');
const { assinaturaValida } = await import('../../src/services/mercadoPago.js');
const { csv } = await import('../../src/services/csv.js');
const v = await import('../../src/utils/validacao.js');
const { cnpjValido } = await import('../../src/controllers/admin/configuracoes.js');

test('senha usa Argon2id', async () => {
  const hash = await hashSenha('uma senha boa');
  assert.match(hash, /^\$argon2id\$v=19\$m=19456,/);
  assert.equal(await conferirSenha(hash, 'uma senha boa'), true);
  assert.equal(await conferirSenha(hash, 'outra senha'), false);
  assert.equal(await conferirSenha(null, 'qualquer'), false);
});
test('cifra do segredo da verificação em duas etapas detecta alteração', () => {
  const c = cifrar('SEGREDO');
  assert.equal(decifrar(c), 'SEGREDO');
  assert.notEqual(cifrar('SEGREDO'), c);
  const b = Buffer.from(c, 'base64'); b[b.length - 1] ^= 1;
  assert.throws(() => decifrar(b.toString('base64')));
});
test('TOTP segue os vetores da RFC 6238', () => {
  const segredo = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  for (const [t, codigo] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037']]) {
    assert.equal(codigoDoPasso(segredo, passoAtual(t * 1000)), codigo);
    assert.equal(verificarTotp(segredo, codigo, null, t * 1000), passoAtual(t * 1000));
  }
});
test('TOTP recusa código repetido, antigo ou malformado', () => {
  const segredo = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', agora = 1234567890000, passo = passoAtual(agora);
  assert.equal(verificarTotp(segredo, codigoDoPasso(segredo, passo), passo, agora), null);
  assert.equal(verificarTotp(segredo, codigoDoPasso(segredo, passo - 2), null, agora), null);
  assert.equal(verificarTotp(segredo, codigoDoPasso(segredo, passo - 1), null, agora), passo - 1);
  for (const x of ['', '12345', '1234567', 'abcdef']) assert.equal(verificarTotp(segredo, x, null, agora), null);
});
test('assinatura do webhook', () => {
  const agora = 1750000000000, ts = String(agora), segredo = 's3gr3do';
  const assinar = (texto, s = segredo) => `ts=${ts},v1=${createHmac('sha256', s).update(texto).digest('hex')}`;
  const base = { requestId: 'req-1', dataId: '123' }, certa = assinar(`id:123;request-id:req-1;ts:${ts};`);
  assert.equal(assinaturaValida({ ...base, assinatura: certa }, segredo, agora), true);
  assert.equal(assinaturaValida({ ...base, dataId: '124', assinatura: certa }, segredo, agora), false);
  assert.equal(assinaturaValida({ ...base, assinatura: assinar(`id:123;request-id:req-1;ts:${ts};`, 'outro') }, segredo, agora), false);
  assert.equal(assinaturaValida({ ...base, assinatura: certa }, segredo, agora + 11 * 60_000), false);
  assert.equal(assinaturaValida({ ...base, assinatura: certa }, '', agora), false);
  for (const assinatura of [undefined, '', 'lixo', `ts=${ts}`, 'v1=abc']) assert.equal(assinaturaValida({ ...base, assinatura }, segredo, agora), false);
});
test('CSV não leva fórmulas para a planilha', () => {
  const t = csv({ a: 'A', b: 'B' }, [{ a: '=HYPERLINK("http://x")', b: '+55' }, { a: '@SUM(1)', b: '-10,50' }, { a: 'com;ponto', b: 'linha\nnova' }]);
  assert.ok(t.includes(`"'=HYPERLINK(""http://x"")"`));
  assert.ok(t.includes(`'+55`) && t.includes(`'@SUM(1)`));
  assert.ok(t.includes(';-10,50'));
  assert.ok(t.includes('"com;ponto"') && t.includes('"linha\nnova"'));
});
test('texto invisível é removido', () => {
  assert.equal(v.limparTexto('Olá\u200B \u202Emundo\u{E0041}\u0000'), 'Olá mundo');
  assert.equal(v.limparTexto('Calça 👕 ção'), 'Calça 👕 ção');
});
test('dinheiro em português', () => {
  for (const [t, c] of [['129,90', 12990], ['1.299,90', 129990], ['R$ 10', 1000], ['99.9', 9990], ['0', 0]]) assert.equal(v.centavos(t), c);
  for (const t of ['', 'abc', '-5', '1,999', '1e3', '10,2,0']) assert.ok(Number.isNaN(v.centavos(t)), t);
});
test('links perigosos são recusados', () => {
  for (const bom of ['/lancamentos', '/categoria/tenis?ordem=menor', 'https://exemplo.com/a']) assert.equal(v.linkSeguro.safeParse(bom).success, true, bom);
  for (const ruim of ['javascript:alert(1)', '//mau.com', '/\\mau.com', 'http://x.com', 'data:text/html,x', '']) assert.equal(v.linkSeguro.safeParse(ruim).success, false, ruim);
  assert.equal(v.caminhoInterno('//mau.com', '/conta'), '/conta');
  assert.equal(v.caminhoInterno('/checkout'), '/checkout');
});
test('CNPJ numérico e alfanumérico', () => {
  assert.equal(cnpjValido('11.222.333/0001-81'), true);
  assert.equal(cnpjValido('12.ABC.345/01DE-35'), true);
  for (const x of ['11.222.333/0001-82', '00.000.000/0000-00', '123']) assert.equal(cnpjValido(x), false);
});

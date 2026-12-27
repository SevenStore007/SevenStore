process.env.NODE_ENV = 'test';
import assert from 'node:assert/strict';
import test from 'node:test';
const { aplicarRegras, ufDoCep } = await import('../../src/services/frete.js');

const regra = extra => ({ id: 1, nome: 'Entrega', ufs: null, cep_inicio: null, cep_fim: null, peso_max_g: null, valor: 2000, valor_kg_extra: 500, gratis_acima: null, prazo_min: 3, prazo_max: 5, ...extra });
const pedido = { cep: '30130000', uf: 'MG', pesoG: 900, valorProdutos: 10000 };

test('UF pelo CEP', () => {
  for (const [cep, uf] of [['01001000', 'SP'], ['20040002', 'RJ'], ['30130000', 'MG'], ['69900000', 'AC'], ['73015132', 'DF'], ['99999999', 'RS'], ['00000000', null]]) assert.equal(ufDoCep(cep), uf);
});
test('regra por estado, faixa de CEP e peso', () => {
  const n = r => aplicarRegras([regra(r)], pedido).length;
  assert.equal(n({}), 1);
  assert.equal(n({ ufs: 'SP,MG' }), 1);
  assert.equal(n({ ufs: 'SP' }), 0);
  assert.equal(n({ cep_inicio: '30000000', cep_fim: '31999999' }), 1);
  assert.equal(n({ cep_inicio: '31000000', cep_fim: '31999999' }), 0);
  assert.equal(n({ peso_max_g: 900 }), 1);
  assert.equal(n({ peso_max_g: 899 }), 0);
});
test('entrega da loja é marcada como tal', () => {
  const [o] = aplicarRegras([regra({ cep_inicio: '38400000', cep_fim: '38415999', entrega_propria: 1 })], { cep: '38400100', uf: 'MG', pesoG: 500, valorProdutos: 1000 });
  assert.equal(o.propria, true);
});

test('quilo extra e frete grátis', () => {
  const valor = (r, p) => aplicarRegras([regra(r)], { ...pedido, ...p })[0].valor;
  assert.equal(valor({}, { pesoG: 1000 }), 2000);
  assert.equal(valor({}, { pesoG: 1001 }), 2500);
  assert.equal(valor({}, { pesoG: 3000 }), 3000);
  assert.equal(valor({ gratis_acima: 10000 }), 0);
  assert.equal(valor({ gratis_acima: 10001 }), 2000);
});

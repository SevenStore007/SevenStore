import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularTotais, descontoCupom, faltaFreteGratis, pacote, parcela, pontosDaCompra, precoPix, problemaCupom } from '../../src/services/precos.js';

const cupom = extra => ({ ativo: 1, tipo: 'percentual', valor: 10, minimo: 0, limite_uso: null, usos: 0, inicio: null, fim: null, ...extra });
const itens = [{ preco_final: 9990, quantidade: 2 }, { preco_final: 5000, quantidade: 1 }];

test('subtotal, cupom, Pix e frete são somados em centavos', () => {
  assert.deepEqual(calcularTotais({ itens, frete: 1990, forma: 'credito', pixPercentual: 3 }), { subtotal: 24980, desconto_cupom: 0, desconto_pix: 0, frete: 1990, total: 26970 });
  // 10% de 24980 = 2498; 3% de 22482 = 674,46, arredondado para 674. O frete não entra no desconto.
  assert.deepEqual(calcularTotais({ itens, cupom: cupom(), frete: 1990, forma: 'pix', pixPercentual: 3 }), { subtotal: 24980, desconto_cupom: 2498, desconto_pix: 674, frete: 1990, total: 23798 });
});
test('cupom fixo nunca deixa o valor negativo', () => {
  assert.equal(descontoCupom(cupom({ tipo: 'fixo', valor: 50000 }), 24980), 24980);
  assert.equal(calcularTotais({ itens, cupom: cupom({ tipo: 'fixo', valor: 50000 }), frete: 1000, forma: 'pix', pixPercentual: 3 }).total, 1000);
});
test('cupom respeita validade, limite, mínimo e situação', () => {
  const agora = new Date('2026-06-15T12:00:00Z');
  assert.equal(problemaCupom(cupom(), 100, agora), null);
  assert.match(problemaCupom(null, 100, agora), /não encontrado/);
  assert.match(problemaCupom(cupom({ ativo: 0 }), 100, agora), /não encontrado/);
  assert.match(problemaCupom(cupom({ inicio: '2026-06-16' }), 100, agora), /ainda não/);
  assert.match(problemaCupom(cupom({ fim: '2026-06-15T12:00:00Z' }), 100, agora), /venceu/);
  assert.match(problemaCupom(cupom({ limite_uso: 5, usos: 5 }), 100, agora), /limite/);
  assert.match(problemaCupom(cupom({ minimo: 10000 }), 9999, agora), /100,00/);
  assert.equal(problemaCupom(cupom({ minimo: 10000 }), 10000, agora), null);
});
test('quanto falta para o frete grátis', () => {
  assert.equal(faltaFreteGratis(10000, 0), null);
  assert.equal(faltaFreteGratis(10000, 29990), 19990);
  assert.equal(faltaFreteGratis(30000, 29990), 0);
});

test('pontos: só faixas completas, sem número negativo', () => {
  const regra = { cada: 1000, ganha: 2 };
  assert.deepEqual([999, 1000, 19990, 0, -500].map(v => pontosDaCompra(v, regra)), [0, 2, 38, 0, 0]);
});

test('preço no Pix, parcela e pacote', () => {
  assert.equal(precoPix(10000, 3), 9700);
  assert.equal(precoPix(10000, 0), 10000);
  assert.equal(parcela(10000, 6), 1667);
  assert.deepEqual(pacote([{ peso_g: 300, altura_cm: 5, largura_cm: 25, comprimento_cm: 30, quantidade: 2 }, { peso_g: 1000, altura_cm: 13, largura_cm: 22, comprimento_cm: 34, quantidade: 1 }]),
    { peso_g: 1600, altura_cm: 23, largura_cm: 25, comprimento_cm: 34 });
});

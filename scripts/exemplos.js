// Catálogo de demonstração, para ver a loja funcionando antes do cadastro real. Não roda em produção.
import { pool, q, um } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { criarProduto, exemplosDePontos, imagem, PRODUTOS, PRODUTOS_NOVOS } from './catalogo-exemplo.js';

if (env.producao) throw new Error('Os exemplos não podem ser instalados em produção.');
if (await um('SELECT id FROM produtos LIMIT 1')) throw new Error('Já existem produtos cadastrados. Nada foi alterado.');

for (const [i, [nome, slug]] of [['Nike', 'nike'], ['Adidas', 'adidas'], ['Puma', 'puma']].entries()) {
  await q('INSERT IGNORE INTO marcas (nome, slug, no_menu, ordem) VALUES (?, ?, 1, ?)', [nome, slug, i + 1]);
}
for (const p of [...PRODUTOS, ...PRODUTOS_NOVOS]) await criarProduto(p);

for (const [i, [titulo, nome, link]] of [['Lançamentos', 'lancamentos', '/lancamentos'], ['Promoções', 'promocoes', '/promocoes'], ['Tênis', 'tenis', '/categoria/tenis']].entries()) {
  await q('INSERT INTO banners (titulo, imagem, imagem_celular, link, ordem) VALUES (?, ?, ?, ?, ?)', [titulo, await imagem(`banner-${nome}`, 'banner'), await imagem(`banner-${nome}-celular`, 'bannerCelular'), link, i + 1]);
}
await q("INSERT INTO cupons (codigo, tipo, valor) VALUES ('SEVEN10', 'percentual', 10)");
for (const [i, [nome, ufs, valor, min, max]] of [['Entrega MG (exemplo)', 'MG', 1990, 3, 6], ['Entrega Sul, Sudeste e Centro-Oeste (exemplo)', 'SP,RJ,ES,PR,SC,RS,GO,DF,MS,MT', 2990, 5, 10], ['Entrega Norte e Nordeste (exemplo)', 'AC,AL,AM,AP,BA,CE,MA,PA,PB,PE,PI,RN,RO,RR,SE,TO', 4490, 8, 15]].entries()) {
  await q('INSERT INTO frete_regras (nome, ufs, valor, prazo_min, prazo_max, ordem) VALUES (?, ?, ?, ?, ?, ?)', [nome, ufs, valor, min, max, i + 1]);
}
await exemplosDePontos();
console.log(`${PRODUTOS.length + PRODUTOS_NOVOS.length} produtos, 3 banners, 1 cupom, 3 prêmios e 3 regras de frete de exemplo criados.`);
await pool.end();

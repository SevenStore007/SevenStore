// Produtos de demonstração e a função que cria cada um. Usado por exemplos.js e por preparar.js.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { q, um } from '../src/config/db.js';
import * as Estoque from '../src/models/Estoque.js';
import * as Produto from '../src/models/Produto.js';
import * as imagens from '../src/services/imagens.js';

const PASTA = path.join(import.meta.dirname, '../database/exemplos');
export const imagem = async (nome, tipo) => imagens.salvar(await readFile(path.join(PASTA, `${nome}.jpg`)), tipo);
const id = async (tabela, slug, pai = null) => slug && (await um(`SELECT id FROM ${tabela} WHERE slug = ? ${tabela === 'categorias' ? 'AND pai_id <=> ?' : ''}`, tabela === 'categorias' ? [slug, pai] : [slug])).id;

const ROUPA = ['p', 'm', 'g', 'gg'], CALCA = ['38', '40', '42', '44'], TENIS = ['38', '39', '40', '41', '42'];
export const PRODUTOS = [
  ['Camiseta oversize Seven (exemplo)', 'camisas', 'oversize', null, 9990, null, ['preto', 'branco'], ROUPA, ['camiseta', 'camiseta-branca'], { lancamento: 1, mostrar_estoque: 1, tabela_medidas: 'Tamanho | Largura (cm) | Comprimento (cm)\nP | 56 | 72\nM | 58 | 74\nG | 60 | 76\nGG | 62 | 78' }],
  ['Calça baggy jeans stone (exemplo)', 'calcas', 'baggy', null, 22990, 18990, ['azul'], CALCA, ['baggy'], { peso_g: 700 }],
  ['Calça cargo preta (exemplo)', 'calcas', 'cargo', null, 17990, null, ['preto'], CALCA, ['cargo'], { lancamento: 1, peso_g: 650 }],
  ['Tênis Nike (exemplo)', 'tenis', null, 'nike', 39990, null, ['branco'], TENIS, ['tenis-a'], { destaque: 1, peso_g: 1100, altura_cm: 13, largura_cm: 22, comprimento_cm: 34 }],
  ['Tênis Adidas (exemplo)', 'tenis', null, 'adidas', 44990, 37990, ['preto'], TENIS, ['tenis-b'], { peso_g: 1100, altura_cm: 13, largura_cm: 22, comprimento_cm: 34 }],
  ['Moletom canguru off white (exemplo)', 'moletons', 'canguru', null, 21990, null, ['off-white'], ROUPA, ['moletom'], { lancamento: 1, peso_g: 800 }],
  ['Jorts azul (exemplo)', 'bermudas', 'jorts', null, 14490, null, ['azul'], CALCA, ['jorts'], { lancamento: 1, peso_g: 450 }],
  ['Corrente cravejada (exemplo)', 'acessorios', 'correntes', null, 5990, null, ['prata'], ['unico'], ['corrente'], { peso_g: 100 }],
  ['Conjunto moletom cinza (exemplo)', 'conjuntos', null, null, 28990, null, ['cinza'], ROUPA, ['conjunto'], { destaque: 1, peso_g: 1300 }],
  ['Chinelo slide preto (exemplo)', 'chinelos', null, null, 7990, null, ['preto'], TENIS, ['chinelo'], { peso_g: 400 }],
  ['Kit 3 meias cano alto (exemplo)', 'outros', 'meias', null, 3990, null, ['branco'], ['unico'], ['meias'], { peso_g: 150 }]
];

// Entraram depois, junto com as áreas novas do menu.
export const PRODUTOS_NOVOS = [
  ['Skate completo Seven (exemplo)', 'skate-shop', null, null, 34990, null, ['preto'], ['unico'], ['skate'], { lancamento: 1, peso_g: 2600, altura_cm: 15, largura_cm: 22, comprimento_cm: 82 }],
  ['Camisa esportiva dry fit (exemplo)', 'sport', null, null, 11990, null, ['preto'], ROUPA, ['sport'], { lancamento: 1, peso_g: 200 }],
  ['Chaveiro Seven (exemplo)', 'acessorios', 'chaveiros', null, 2990, null, ['prata'], ['unico'], ['chaveiro'], { peso_g: 60 }],
  ['Cadarço laces (exemplo)', 'outros', 'cadarcos-laces', null, 1990, null, ['branco'], ['unico'], ['cadarco'], { peso_g: 40 }]
];

export async function criarProduto([nome, cat, sub, marca, preco, promo, cores, tamanhos, fotos, extra]) {
  const categoria_id = await id('categorias', cat);
  const produtoId = await Produto.criar({
    nome, descricao: 'Produto de demonstração.\n\nEscreva aqui o tecido, o caimento e os cuidados com a peça.', categoria_id, subcategoria_id: sub ? await id('categorias', sub, categoria_id) : null,
    marca_id: marca ? await id('marcas', marca) : null, preco, preco_promocional: promo, promocao: promo ? 1 : 0, ativo: 1, ...extra
  });
  const arquivos = fotos.length > 1 ? fotos.flatMap(f => [`${f}-1`, `${f}-2`]) : [1, 2, 3].map(n => `${fotos[0]}-${n}`);
  for (const a of arquivos) await Produto.adicionarImagem(produtoId, await imagem(a, 'produto'), null);
  if (cores.length > 1) for (const [i, foto] of (await Produto.imagens(produtoId)).entries()) await Produto.definirCorImagem(produtoId, foto.id, await id('cores', cores[Math.floor(i / 2)]));
  for (const [c, cor] of cores.entries()) for (const [t, tamanho] of tamanhos.entries()) {
    const v = await Produto.criarVariacao(produtoId, { tamanho_id: await id('tamanhos', tamanho), cor_id: await id('cores', cor), estoque_minimo: 2 });
    const n = (t * 3 + c * 5 + produtoId) % 9 || (cores.length * tamanhos.length === 1 ? 5 : 0);
    if (n) await Estoque.movimentar({ variacaoId: v, tipo: 'entrada', quantidade: n, motivo: 'Estoque de demonstração' });
  }
}

/** Acrescenta os exemplos das áreas novas em uma instalação que já existia. O que foi excluído no painel não volta. */
export async function completarProdutos() {
  let n = 0;
  for (const p of PRODUTOS_NOVOS) {
    const categoria = await um('SELECT id FROM categorias WHERE slug = ? AND pai_id IS NULL', [p[1]]);
    if (!categoria || (p[2] && !await um('SELECT id FROM categorias WHERE slug = ? AND pai_id = ?', [p[2], categoria.id])) || await um('SELECT id FROM produtos WHERE nome = ?', [p[0]])) continue;
    await criarProduto(p);
    n++;
  }
  return n;
}

/** Prêmios de demonstração. Liga o programa de pontos só se a loja nunca mexeu nele. */
export async function exemplosDePontos() {
  if (await um("SELECT chave FROM configuracoes WHERE chave = 'pontos_ativo'") || await um('SELECT id FROM recompensas LIMIT 1')) return false;
  await q("INSERT INTO configuracoes (chave, valor) VALUES ('pontos_ativo', 'true'), ('pontos_trocas', 'true'), ('pontos_cada', '1000'), ('pontos_ganha', '1')");
  await q(`INSERT INTO recompensas (nome, descricao, tipo, pontos, cupom_tipo, cupom_valor, cupom_minimo, cupom_dias, estoque, imagem, ordem) VALUES
    ('Cupom de 10% (exemplo)', 'Vale para qualquer compra no site.', 'cupom', 20, 'percentual', 10, 0, 30, NULL, NULL, 1),
    ('Cupom de R$ 30 (exemplo)', 'Vale para compras a partir de R$ 150,00.', 'cupom', 35, 'fixo', 3000, 15000, 30, NULL, NULL, 2),
    ('Chaveiro Seven de brinde (exemplo)', 'Enquanto durar o estoque.', 'brinde', 15, NULL, NULL, 0, NULL, 10, ?, 3)`, [await imagem('chaveiro-1', 'produto')]);
  return true;
}

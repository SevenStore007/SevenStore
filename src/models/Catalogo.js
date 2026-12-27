// Categorias, marcas, cores e tamanhos.
import { q, um } from '../config/db.js';

const VALIDADE = 15_000;
let menuGuardado = null, ate = 0;
export const esquecerMenu = () => { menuGuardado = null; };

/** Categorias na ordem do menu, cada uma com seus links de segundo nível. */
export async function menu() {
  if (menuGuardado && Date.now() < ate) return menuGuardado;
  const [categorias, marcas] = await Promise.all([
    q('SELECT id, pai_id, nome, slug, texto_ver_todos, usa_marcas FROM categorias WHERE ativo = 1 ORDER BY ordem, nome'),
    q('SELECT nome, slug FROM marcas WHERE ativo = 1 AND no_menu = 1 ORDER BY ordem, nome')
  ]);
  menuGuardado = categorias.filter(c => !c.pai_id).map(c => ({
    ...c,
    url: `/categoria/${c.slug}`,
    itens: c.usa_marcas
      ? marcas.map(m => ({ nome: m.nome, url: `/categoria/${c.slug}?marca=${m.slug}` }))
      : categorias.filter(s => s.pai_id === c.id).map(s => ({ nome: s.nome, url: `/categoria/${c.slug}/${s.slug}` }))
  }));
  ate = Date.now() + VALIDADE;
  return menuGuardado;
}

export const categoriaPorSlug = slug => um('SELECT * FROM categorias WHERE slug = ? AND pai_id IS NULL AND ativo = 1', [slug]);
export const subcategoriaPorSlug = (paiId, slug) => um('SELECT * FROM categorias WHERE slug = ? AND pai_id = ? AND ativo = 1', [slug, paiId]);

export const categorias = () => q(`SELECT c.*, p.nome AS pai, p.slug AS pai_slug FROM categorias c LEFT JOIN categorias p ON p.id = c.pai_id
  ORDER BY COALESCE(p.ordem, c.ordem), COALESCE(p.id, c.id), c.pai_id IS NOT NULL, c.ordem, c.nome`);
export const marcas = () => q('SELECT * FROM marcas ORDER BY ordem, nome');
export const cores = () => q('SELECT * FROM cores ORDER BY ordem, nome');
export const tamanhos = () => q('SELECT * FROM tamanhos ORDER BY ordem, nome');

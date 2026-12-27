-- Subcategoria oculta deixa de aparecer na trilha e nos atalhos: o link dela levaria a uma página que não existe.
CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_catalogo AS
SELECT p.id, p.nome, p.slug, p.descricao, p.tabela_medidas, p.categoria_id, p.subcategoria_id, p.marca_id,
  p.peso_g, p.altura_cm, p.largura_cm, p.comprimento_cm, p.mostrar_estoque,
  p.lancamento, p.destaque, p.vendidos, p.criado_em, p.atualizado_em,
  v.preco, v.preco_final,
  c.nome AS categoria, c.slug AS categoria_slug,
  s.nome AS subcategoria, s.slug AS subcategoria_slug,
  m.nome AS marca, m.slug AS marca_slug,
  (SELECT i.arquivo FROM produto_imagens i WHERE i.produto_id = p.id ORDER BY i.ordem, i.id LIMIT 1) AS imagem,
  (SELECT COALESCE(SUM(pv.estoque), 0) FROM produto_variacoes pv WHERE pv.produto_id = p.id AND pv.ativo = 1) AS estoque_total
FROM produtos p
JOIN vw_precos v ON v.id = p.id
JOIN categorias c ON c.id = p.categoria_id AND c.ativo = 1
LEFT JOIN categorias s ON s.id = p.subcategoria_id AND s.ativo = 1
LEFT JOIN marcas m ON m.id = p.marca_id
WHERE p.ativo = 1 AND p.excluido_em IS NULL;

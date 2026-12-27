-- Nomes novos do menu. O endereço (slug) não muda, para não quebrar links já compartilhados.
-- Só altera quem ainda está com o nome original: o que a loja já renomeou no painel é mantido.
UPDATE categorias SET nome = 'Moletons/Inverno', texto_ver_todos = 'Ver todos de moletons/inverno' WHERE pai_id IS NULL AND slug = 'moletons' AND nome = 'Moletons';
UPDATE categorias SET nome = 'Brincos/Piercings' WHERE slug = 'brincos' AND nome = 'Brincos';
UPDATE categorias SET nome = 'Gorro/Bandana' WHERE slug = 'gorro' AND nome = 'Gorro';
UPDATE categorias SET nome = 'Perfumaria' WHERE slug = 'perfume' AND nome IN ('Perfume', 'Perfumes');

-- Skate Shop vem logo depois de Outros, e Sport em seguida.
SET @depois := (SELECT COALESCE(MAX(IF(slug = 'outros', ordem, NULL)), MAX(ordem), 0) FROM categorias WHERE pai_id IS NULL);
UPDATE categorias SET ordem = ordem + 2 WHERE pai_id IS NULL AND ordem > @depois;
INSERT INTO categorias (nome, slug, ordem)
SELECT n.nome, n.slug, @depois + n.pos FROM (SELECT 'Skate Shop' nome, 'skate-shop' slug, 1 pos UNION ALL SELECT 'Sport', 'sport', 2) n
WHERE NOT EXISTS (SELECT 1 FROM categorias c WHERE c.pai_id IS NULL AND c.slug = n.slug);

INSERT INTO categorias (pai_id, nome, slug, ordem)
SELECT p.id, n.nome, n.slug, (SELECT COALESCE(MAX(s.ordem), 0) + 1 FROM categorias s WHERE s.pai_id = p.id)
FROM (SELECT 'acessorios' pai, 'Chaveiros' nome, 'chaveiros' slug UNION ALL SELECT 'outros', 'Cadarços/Laces', 'cadarcos-laces') n
JOIN categorias p ON p.slug = n.pai AND p.pai_id IS NULL
WHERE NOT EXISTS (SELECT 1 FROM categorias c WHERE c.pai_id = p.id AND c.slug = n.slug);

-- "Fora de estoque" marcado pela equipe: a venda para sem mexer na contagem das peças.
ALTER TABLE produtos ADD COLUMN fora_de_estoque TINYINT(1) NOT NULL DEFAULT 0 AFTER ativo;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW vw_catalogo AS
SELECT p.id, p.nome, p.slug, p.descricao, p.tabela_medidas, p.categoria_id, p.subcategoria_id, p.marca_id,
  p.peso_g, p.altura_cm, p.largura_cm, p.comprimento_cm, p.mostrar_estoque,
  p.lancamento, p.destaque, p.vendidos, p.criado_em, p.atualizado_em, p.fora_de_estoque,
  v.preco, v.preco_final,
  c.nome AS categoria, c.slug AS categoria_slug,
  s.nome AS subcategoria, s.slug AS subcategoria_slug,
  m.nome AS marca, m.slug AS marca_slug,
  (SELECT i.arquivo FROM produto_imagens i WHERE i.produto_id = p.id ORDER BY i.ordem, i.id LIMIT 1) AS imagem,
  IF(p.fora_de_estoque = 1, 0, (SELECT COALESCE(SUM(pv.estoque), 0) FROM produto_variacoes pv WHERE pv.produto_id = p.id AND pv.ativo = 1)) AS estoque_total
FROM produtos p
JOIN vw_precos v ON v.id = p.id
JOIN categorias c ON c.id = p.categoria_id AND c.ativo = 1
LEFT JOIN categorias s ON s.id = p.subcategoria_id AND s.ativo = 1
LEFT JOIN marcas m ON m.id = p.marca_id
WHERE p.ativo = 1 AND p.excluido_em IS NULL;

-- Quem pediu para ser avisado quando o produto voltar.
CREATE TABLE avisos_estoque (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  produto_id INT UNSIGNED NOT NULL,
  variacao_id INT UNSIGNED NULL COMMENT 'Vazio: qualquer tamanho e cor',
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(190) NULL,
  whatsapp VARCHAR(20) NULL,
  tentativas TINYINT UNSIGNED NOT NULL DEFAULT 0,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  chegou_em DATETIME NULL COMMENT 'Quando o estoque voltou e o e-mail saiu',
  conversa_em DATETIME NULL COMMENT 'Quando a equipe abriu a conversa no WhatsApp',
  KEY ix_aviso_fila (chegou_em, produto_id),
  CONSTRAINT fk_aviso_prod FOREIGN KEY (produto_id) REFERENCES produtos (id) ON DELETE CASCADE,
  CONSTRAINT fk_aviso_var FOREIGN KEY (variacao_id) REFERENCES produto_variacoes (id) ON DELETE CASCADE
);

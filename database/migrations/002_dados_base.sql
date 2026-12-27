-- Dados de que a loja precisa para funcionar. Nada aqui é informação da empresa.

INSERT INTO perfis (nome, proprietario, permissoes) VALUES
('Proprietário', 1, '[]'),
('Gerente', 0, '["relatorios.ver","produtos.ver","produtos.editar","custos.ver","catalogo.editar","estoque.ver","estoque.movimentar","pedidos.ver","pedidos.criar","pedidos.editar","pedidos.desconto","pedidos.reembolsar","clientes.ver","clientes.editar","conteudo.editar","cupons.editar","frete.editar","avaliacoes.moderar","mensagens.ver","auditoria.ver"]'),
('Vendedor', 0, '["produtos.ver","pedidos.ver","pedidos.criar","pedidos.editar"]'),
('Estoquista', 0, '["produtos.ver","estoque.ver","estoque.movimentar"]');

INSERT INTO categorias (nome, slug, texto_ver_todos, usa_marcas, ordem) VALUES
('Camisas', 'camisas', 'Ver todas as camisas', 0, 1),
('Moletons', 'moletons', 'Ver todos os moletons', 0, 2),
('Calças', 'calcas', 'Ver todas as calças', 0, 3),
('Bermudas', 'bermudas', 'Ver todas as bermudas', 0, 4),
('Tênis', 'tenis', 'Ver todos os tênis', 1, 5),
('Conjuntos', 'conjuntos', NULL, 0, 6),
('Chinelos', 'chinelos', NULL, 0, 7),
('Acessórios', 'acessorios', 'Ver todos os acessórios', 0, 8),
('Outros', 'outros', 'Ver todos os outros produtos', 0, 9);

INSERT INTO categorias (pai_id, nome, slug, ordem)
SELECT c.id, s.nome, s.slug, s.ordem FROM categorias c JOIN (
  SELECT 'camisas' pai, 'Oversize' nome, 'oversize' slug, 1 ordem
  UNION ALL SELECT 'camisas', 'Premium', 'premium', 2
  UNION ALL SELECT 'camisas', 'Time', 'time', 3
  UNION ALL SELECT 'camisas', 'Caneladas', 'caneladas', 4
  UNION ALL SELECT 'camisas', 'Polo', 'polo', 5
  UNION ALL SELECT 'moletons', 'Canguru', 'canguru', 1
  UNION ALL SELECT 'moletons', 'Careca', 'careca', 2
  UNION ALL SELECT 'moletons', 'Corta vento', 'corta-vento', 3
  UNION ALL SELECT 'calcas', 'Baggy', 'baggy', 1
  UNION ALL SELECT 'calcas', 'Cargo', 'cargo', 2
  UNION ALL SELECT 'calcas', 'Reta', 'reta', 3
  UNION ALL SELECT 'calcas', 'Barrel', 'barrel', 4
  UNION ALL SELECT 'calcas', 'Carpinteiro', 'carpinteiro', 5
  UNION ALL SELECT 'calcas', 'Balão', 'balao', 6
  UNION ALL SELECT 'calcas', 'Moletom', 'moletom', 7
  UNION ALL SELECT 'bermudas', 'Jorts', 'jorts', 1
  UNION ALL SELECT 'bermudas', 'Cargo', 'cargo', 2
  UNION ALL SELECT 'bermudas', 'Jeans', 'jeans', 3
  UNION ALL SELECT 'bermudas', 'Tactel e dry fit', 'tactel-e-dry-fit', 4
  UNION ALL SELECT 'acessorios', 'Boné', 'bone', 1
  UNION ALL SELECT 'acessorios', 'Gorro', 'gorro', 2
  UNION ALL SELECT 'acessorios', 'Shoulder bag', 'shoulder-bag', 3
  UNION ALL SELECT 'acessorios', 'Correntes', 'correntes', 4
  UNION ALL SELECT 'acessorios', 'Pulseiras', 'pulseiras', 5
  UNION ALL SELECT 'acessorios', 'Brincos', 'brincos', 6
  UNION ALL SELECT 'acessorios', 'Óculos', 'oculos', 7
  UNION ALL SELECT 'acessorios', 'Relógios', 'relogios', 8
  UNION ALL SELECT 'acessorios', 'Cintos', 'cintos', 9
  UNION ALL SELECT 'acessorios', 'Carteiras', 'carteiras', 10
  UNION ALL SELECT 'outros', 'Meias', 'meias', 1
  UNION ALL SELECT 'outros', 'Cuecas', 'cuecas', 2
  UNION ALL SELECT 'outros', 'Perfume', 'perfume', 3
  UNION ALL SELECT 'outros', 'Tabacaria', 'tabacaria', 4
) s ON s.pai = c.slug;

INSERT INTO tamanhos (nome, slug, ordem) VALUES
('Único', 'unico', 1), ('PP', 'pp', 10), ('P', 'p', 11), ('M', 'm', 12), ('G', 'g', 13), ('GG', 'gg', 14), ('XG', 'xg', 15),
('34', '34', 34), ('35', '35', 35), ('36', '36', 36), ('37', '37', 37), ('38', '38', 38), ('39', '39', 39), ('40', '40', 40),
('41', '41', 41), ('42', '42', 42), ('43', '43', 43), ('44', '44', 44), ('46', '46', 46);

INSERT INTO cores (nome, slug, hex, ordem) VALUES
('Preto', 'preto', '#0b0b0b', 1), ('Branco', 'branco', '#ffffff', 2), ('Off white', 'off-white', '#f1ebdd', 3),
('Cinza', 'cinza', '#8a8a8a', 4), ('Azul', 'azul', '#2f4d7a', 5), ('Verde', 'verde', '#3b5b3f', 6),
('Vermelho', 'vermelho', '#a3201f', 7), ('Marrom', 'marrom', '#5f4030', 8), ('Bege', 'bege', '#cbb592', 9),
('Prata', 'prata', '#c4c7cc', 10), ('Dourado', 'dourado', '#c9a24a', 11);

-- Estrutura inicial. Valores em dinheiro são inteiros em centavos. Datas em UTC.

CREATE TABLE sessoes (
  id CHAR(64) NOT NULL PRIMARY KEY COMMENT 'SHA-256 do identificador; o valor do cookie nunca é gravado',
  area ENUM('loja','admin') NOT NULL,
  usuario_id INT UNSIGNED NULL,
  dados JSON NOT NULL,
  expira_em DATETIME NOT NULL,
  KEY ix_sessoes_expira (expira_em),
  KEY ix_sessoes_usuario (area, usuario_id)
);

CREATE TABLE configuracoes (
  chave VARCHAR(60) NOT NULL PRIMARY KEY,
  valor JSON NOT NULL,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Equipe -------------------------------------------------------------------

CREATE TABLE perfis (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(60) NOT NULL UNIQUE,
  proprietario TINYINT(1) NOT NULL DEFAULT 0,
  permissoes JSON NOT NULL
);

CREATE TABLE funcionarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  telefone VARCHAR(20) NULL,
  cargo VARCHAR(80) NULL,
  admissao DATE NULL,
  perfil_id INT UNSIGNED NOT NULL,
  senha_hash VARCHAR(255) NULL COMMENT 'Nulo até a pessoa aceitar o convite',
  totp_segredo VARCHAR(255) NULL COMMENT 'Cifrado com AES-256-GCM',
  totp_ativo TINYINT(1) NOT NULL DEFAULT 0,
  totp_ultimo_passo BIGINT NULL COMMENT 'Impede reutilizar o mesmo código',
  codigos_reserva JSON NULL COMMENT 'Hashes SHA-256 dos códigos ainda não usados',
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  tentativas_falhas INT UNSIGNED NOT NULL DEFAULT 0,
  bloqueado_ate DATETIME NULL,
  ultimo_acesso DATETIME NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_func_perfil FOREIGN KEY (perfil_id) REFERENCES perfis (id)
);

CREATE TABLE auditoria (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  funcionario_id INT UNSIGNED NULL,
  funcionario_nome VARCHAR(120) NOT NULL,
  acao VARCHAR(60) NOT NULL,
  entidade VARCHAR(40) NOT NULL,
  entidade_id VARCHAR(40) NULL,
  antes JSON NULL,
  depois JSON NULL,
  ip VARCHAR(45) NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_aud_data (criado_em),
  KEY ix_aud_entidade (entidade, entidade_id),
  CONSTRAINT fk_aud_func FOREIGN KEY (funcionario_id) REFERENCES funcionarios (id)
);

-- Clientes -----------------------------------------------------------------

CREATE TABLE clientes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  telefone VARCHAR(20) NULL,
  senha_hash VARCHAR(255) NULL,
  aceite_politica_em DATETIME NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  anonimizado_em DATETIME NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE enderecos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT UNSIGNED NOT NULL,
  apelido VARCHAR(40) NOT NULL DEFAULT 'Casa',
  cep CHAR(8) NOT NULL,
  rua VARCHAR(160) NOT NULL,
  numero VARCHAR(20) NOT NULL,
  complemento VARCHAR(80) NULL,
  bairro VARCHAR(100) NOT NULL,
  cidade VARCHAR(100) NOT NULL,
  uf CHAR(2) NOT NULL,
  principal TINYINT(1) NOT NULL DEFAULT 0,
  CONSTRAINT fk_end_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id) ON DELETE CASCADE
);

CREATE TABLE tokens (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('senha_cliente','senha_admin') NOT NULL,
  usuario_id INT UNSIGNED NOT NULL,
  hash CHAR(64) NOT NULL UNIQUE,
  expira_em DATETIME NOT NULL,
  usado_em DATETIME NULL,
  KEY ix_tokens_usuario (tipo, usuario_id)
);

-- Catálogo -----------------------------------------------------------------

CREATE TABLE categorias (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pai_id INT UNSIGNED NULL,
  nome VARCHAR(80) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  texto_ver_todos VARCHAR(80) NULL,
  usa_marcas TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'O submenu lista as marcas em vez de subcategorias (Tênis)',
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  chave_pai INT UNSIGNED GENERATED ALWAYS AS (IFNULL(pai_id, 0)) VIRTUAL,
  UNIQUE KEY uq_cat_slug (chave_pai, slug),
  CONSTRAINT fk_cat_pai FOREIGN KEY (pai_id) REFERENCES categorias (id)
);

CREATE TABLE marcas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  no_menu TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Aparece no submenu das categorias que usam marcas',
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE cores (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(60) NOT NULL UNIQUE,
  slug VARCHAR(80) NOT NULL UNIQUE,
  hex CHAR(7) NOT NULL,
  ordem INT NOT NULL DEFAULT 0
);

CREATE TABLE tamanhos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(20) NOT NULL UNIQUE,
  slug VARCHAR(30) NOT NULL UNIQUE,
  ordem INT NOT NULL DEFAULT 0
);

CREATE TABLE produtos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(140) NOT NULL,
  slug VARCHAR(170) NOT NULL UNIQUE,
  descricao TEXT NOT NULL,
  tabela_medidas TEXT NULL COMMENT 'Uma linha por tamanho, colunas separadas por |',
  categoria_id INT UNSIGNED NOT NULL,
  subcategoria_id INT UNSIGNED NULL,
  marca_id INT UNSIGNED NULL,
  preco INT UNSIGNED NOT NULL,
  preco_promocional INT UNSIGNED NULL,
  custo INT UNSIGNED NULL,
  peso_g INT UNSIGNED NOT NULL DEFAULT 300,
  altura_cm INT UNSIGNED NOT NULL DEFAULT 5,
  largura_cm INT UNSIGNED NOT NULL DEFAULT 25,
  comprimento_cm INT UNSIGNED NOT NULL DEFAULT 30,
  mostrar_estoque TINYINT(1) NOT NULL DEFAULT 0,
  lancamento TINYINT(1) NOT NULL DEFAULT 0,
  destaque TINYINT(1) NOT NULL DEFAULT 0,
  promocao TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Liga o preço promocional',
  ativo TINYINT(1) NOT NULL DEFAULT 0,
  vendidos INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Recalculado a partir dos pedidos pagos',
  excluido_em DATETIME NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_prod_categoria (categoria_id, subcategoria_id),
  KEY ix_prod_marca (marca_id),
  CONSTRAINT fk_prod_cat FOREIGN KEY (categoria_id) REFERENCES categorias (id),
  CONSTRAINT fk_prod_sub FOREIGN KEY (subcategoria_id) REFERENCES categorias (id),
  CONSTRAINT fk_prod_marca FOREIGN KEY (marca_id) REFERENCES marcas (id)
);

CREATE TABLE produto_imagens (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  produto_id INT UNSIGNED NOT NULL,
  arquivo VARCHAR(80) NOT NULL,
  alt VARCHAR(160) NULL,
  ordem INT NOT NULL DEFAULT 0 COMMENT 'A de menor ordem é a foto principal',
  KEY ix_img_produto (produto_id, ordem),
  CONSTRAINT fk_img_produto FOREIGN KEY (produto_id) REFERENCES produtos (id) ON DELETE CASCADE
);

CREATE TABLE produto_variacoes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  produto_id INT UNSIGNED NOT NULL,
  tamanho_id INT UNSIGNED NOT NULL,
  cor_id INT UNSIGNED NOT NULL,
  estoque INT UNSIGNED NOT NULL DEFAULT 0,
  estoque_minimo INT UNSIGNED NOT NULL DEFAULT 2,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_variacao (produto_id, tamanho_id, cor_id),
  CONSTRAINT fk_var_produto FOREIGN KEY (produto_id) REFERENCES produtos (id),
  CONSTRAINT fk_var_tamanho FOREIGN KEY (tamanho_id) REFERENCES tamanhos (id),
  CONSTRAINT fk_var_cor FOREIGN KEY (cor_id) REFERENCES cores (id)
);

CREATE TABLE promocoes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  percentual TINYINT UNSIGNED NOT NULL,
  alvo ENUM('todos','categoria','marca') NOT NULL DEFAULT 'todos',
  categoria_id INT UNSIGNED NULL,
  marca_id INT UNSIGNED NULL,
  inicio DATETIME NULL,
  fim DATETIME NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT ck_promo_pct CHECK (percentual BETWEEN 1 AND 90),
  CONSTRAINT fk_promo_cat FOREIGN KEY (categoria_id) REFERENCES categorias (id),
  CONSTRAINT fk_promo_marca FOREIGN KEY (marca_id) REFERENCES marcas (id)
);

-- Fonte única do preço de venda: usada na vitrine, nos filtros, no carrinho e no fechamento do pedido.
CREATE SQL SECURITY INVOKER VIEW vw_precos AS
SELECT b.id, b.preco,
  LEAST(b.preco_produto, CAST(ROUND(b.preco * (100 - b.pct_campanha) / 100) AS SIGNED)) AS preco_final
FROM (
  SELECT p.id, p.preco,
    IF(p.promocao = 1 AND p.preco_promocional IS NOT NULL AND p.preco_promocional < p.preco, p.preco_promocional, p.preco) AS preco_produto,
    COALESCE((
      SELECT MAX(pr.percentual) FROM promocoes pr
      WHERE pr.ativo = 1
        AND (pr.inicio IS NULL OR pr.inicio <= UTC_TIMESTAMP())
        AND (pr.fim IS NULL OR pr.fim > UTC_TIMESTAMP())
        AND (pr.alvo = 'todos'
          OR (pr.alvo = 'categoria' AND pr.categoria_id IN (p.categoria_id, p.subcategoria_id))
          OR (pr.alvo = 'marca' AND pr.marca_id = p.marca_id))
    ), 0) AS pct_campanha
  FROM produtos p
) b;

-- Só o que o cliente pode ver.
CREATE SQL SECURITY INVOKER VIEW vw_catalogo AS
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
LEFT JOIN categorias s ON s.id = p.subcategoria_id
LEFT JOIN marcas m ON m.id = p.marca_id
WHERE p.ativo = 1 AND p.excluido_em IS NULL;

-- Vendas -------------------------------------------------------------------

CREATE TABLE cupons (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(30) NOT NULL UNIQUE,
  tipo ENUM('percentual','fixo') NOT NULL,
  valor INT UNSIGNED NOT NULL COMMENT 'Percentual inteiro ou centavos',
  minimo INT UNSIGNED NOT NULL DEFAULT 0,
  inicio DATETIME NULL,
  fim DATETIME NULL,
  limite_uso INT UNSIGNED NULL,
  usos INT UNSIGNED NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE frete_regras (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(80) NOT NULL,
  ufs VARCHAR(120) NULL COMMENT 'Siglas separadas por vírgula; vazio vale para todo o Brasil',
  cep_inicio CHAR(8) NULL,
  cep_fim CHAR(8) NULL,
  peso_max_g INT UNSIGNED NULL,
  valor INT UNSIGNED NOT NULL,
  valor_kg_extra INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Somado por quilo acima do primeiro',
  gratis_acima INT UNSIGNED NULL,
  prazo_min INT UNSIGNED NOT NULL,
  prazo_max INT UNSIGNED NOT NULL,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE pedidos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo CHAR(8) NOT NULL UNIQUE,
  token_acesso CHAR(43) NOT NULL COMMENT 'Permite ao comprador sem conta abrir o próprio pedido',
  chave_envio CHAR(36) NULL UNIQUE COMMENT 'Impede pedido duplicado por duplo clique',
  origem ENUM('site','whatsapp','loja') NOT NULL DEFAULT 'site',
  status ENUM('aguardando_pagamento','pago','em_separacao','enviado','entregue','cancelado','devolvido') NOT NULL DEFAULT 'aguardando_pagamento',
  cliente_id INT UNSIGNED NULL,
  funcionario_id INT UNSIGNED NULL COMMENT 'Quem registrou a venda manual',
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(190) NULL,
  telefone VARCHAR(20) NULL,
  cep CHAR(8) NULL,
  rua VARCHAR(160) NULL,
  numero VARCHAR(20) NULL,
  complemento VARCHAR(80) NULL,
  bairro VARCHAR(100) NULL,
  cidade VARCHAR(100) NULL,
  uf CHAR(2) NULL,
  subtotal INT UNSIGNED NOT NULL,
  desconto_cupom INT UNSIGNED NOT NULL DEFAULT 0,
  desconto_pix INT UNSIGNED NOT NULL DEFAULT 0,
  desconto_manual INT UNSIGNED NOT NULL DEFAULT 0,
  frete INT UNSIGNED NOT NULL DEFAULT 0,
  total INT UNSIGNED NOT NULL,
  cupom_id INT UNSIGNED NULL,
  cupom_codigo VARCHAR(30) NULL,
  forma_pagamento ENUM('pix','credito','debito','dinheiro') NOT NULL,
  frete_servico VARCHAR(100) NULL,
  frete_prazo VARCHAR(60) NULL,
  rastreio VARCHAR(80) NULL,
  observacao VARCHAR(500) NULL,
  alerta VARCHAR(200) NULL COMMENT 'Situação que pede atenção da equipe',
  reservado_ate DATETIME NULL,
  pago_em DATETIME NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_ped_status (status, reservado_ate),
  KEY ix_ped_criado (criado_em),
  KEY ix_ped_cliente (cliente_id),
  CONSTRAINT fk_ped_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id),
  CONSTRAINT fk_ped_func FOREIGN KEY (funcionario_id) REFERENCES funcionarios (id),
  CONSTRAINT fk_ped_cupom FOREIGN KEY (cupom_id) REFERENCES cupons (id) ON DELETE SET NULL
);

CREATE TABLE pedido_itens (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT UNSIGNED NOT NULL,
  produto_id INT UNSIGNED NOT NULL,
  variacao_id INT UNSIGNED NOT NULL,
  nome VARCHAR(140) NOT NULL,
  tamanho VARCHAR(20) NOT NULL,
  cor VARCHAR(60) NOT NULL,
  preco_unitario INT UNSIGNED NOT NULL,
  custo_unitario INT UNSIGNED NULL,
  quantidade INT UNSIGNED NOT NULL,
  em_estoque INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Unidades que já voltaram ao estoque',
  KEY ix_item_produto (produto_id),
  CONSTRAINT fk_item_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id),
  CONSTRAINT fk_item_produto FOREIGN KEY (produto_id) REFERENCES produtos (id),
  CONSTRAINT fk_item_variacao FOREIGN KEY (variacao_id) REFERENCES produto_variacoes (id)
);

CREATE TABLE pedido_historico (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT UNSIGNED NOT NULL,
  status VARCHAR(30) NOT NULL,
  nota VARCHAR(300) NULL,
  autor VARCHAR(120) NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_hist_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id)
);

CREATE TABLE pagamentos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT UNSIGNED NOT NULL,
  provedor VARCHAR(30) NOT NULL,
  provedor_id VARCHAR(80) NOT NULL,
  tipo VARCHAR(30) NOT NULL COMMENT 'pix, cartao ou o método informado pelo provedor',
  status VARCHAR(30) NOT NULL,
  valor INT UNSIGNED NOT NULL,
  reembolsado INT UNSIGNED NOT NULL DEFAULT 0,
  dados JSON NULL COMMENT 'QR Code do Pix ou link de pagamento; nunca dados de cartão',
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pag_provedor (provedor, provedor_id),
  CONSTRAINT fk_pag_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id)
);

CREATE TABLE estoque_movimentos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  variacao_id INT UNSIGNED NOT NULL,
  tipo ENUM('entrada','saida','ajuste','venda','cancelamento','devolucao') NOT NULL,
  quantidade INT NOT NULL COMMENT 'Positivo entra, negativo sai',
  saldo INT UNSIGNED NOT NULL,
  motivo VARCHAR(200) NULL,
  pedido_id INT UNSIGNED NULL,
  funcionario_id INT UNSIGNED NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_mov_variacao (variacao_id, criado_em),
  KEY ix_mov_data (criado_em),
  CONSTRAINT fk_mov_var FOREIGN KEY (variacao_id) REFERENCES produto_variacoes (id),
  CONSTRAINT fk_mov_ped FOREIGN KEY (pedido_id) REFERENCES pedidos (id),
  CONSTRAINT fk_mov_func FOREIGN KEY (funcionario_id) REFERENCES funcionarios (id)
);

CREATE TABLE devolucoes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT UNSIGNED NOT NULL,
  tipo ENUM('troca','devolucao') NOT NULL,
  motivo VARCHAR(500) NOT NULL,
  status ENUM('solicitada','aprovada','concluida','recusada') NOT NULL DEFAULT 'solicitada',
  reembolso INT UNSIGNED NOT NULL DEFAULT 0,
  resposta VARCHAR(500) NULL,
  funcionario_id INT UNSIGNED NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolvido_em DATETIME NULL,
  CONSTRAINT fk_dev_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id),
  CONSTRAINT fk_dev_func FOREIGN KEY (funcionario_id) REFERENCES funcionarios (id)
);

CREATE TABLE devolucao_itens (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  devolucao_id INT UNSIGNED NOT NULL,
  pedido_item_id INT UNSIGNED NOT NULL,
  quantidade INT UNSIGNED NOT NULL,
  nova_variacao_id INT UNSIGNED NULL COMMENT 'Peça que sai na troca',
  CONSTRAINT fk_di_dev FOREIGN KEY (devolucao_id) REFERENCES devolucoes (id) ON DELETE CASCADE,
  CONSTRAINT fk_di_item FOREIGN KEY (pedido_item_id) REFERENCES pedido_itens (id),
  CONSTRAINT fk_di_var FOREIGN KEY (nova_variacao_id) REFERENCES produto_variacoes (id)
);

-- Conteúdo e relacionamento ------------------------------------------------

CREATE TABLE banners (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(120) NOT NULL COMMENT 'Usado como texto alternativo da imagem',
  imagem VARCHAR(80) NULL,
  imagem_celular VARCHAR(80) NULL,
  link VARCHAR(300) NOT NULL DEFAULT '/produtos',
  ordem INT NOT NULL DEFAULT 0,
  inicio DATETIME NULL,
  fim DATETIME NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE avaliacoes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT UNSIGNED NOT NULL COMMENT 'Só quem recebeu o produto avalia',
  produto_id INT UNSIGNED NOT NULL,
  cliente_id INT UNSIGNED NOT NULL,
  nota TINYINT UNSIGNED NOT NULL,
  texto VARCHAR(1000) NOT NULL,
  status ENUM('pendente','aprovada','recusada') NOT NULL DEFAULT 'pendente',
  resposta VARCHAR(1000) NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_avaliacao (pedido_id, produto_id),
  CONSTRAINT ck_nota CHECK (nota BETWEEN 1 AND 5),
  CONSTRAINT fk_ava_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id),
  CONSTRAINT fk_ava_produto FOREIGN KEY (produto_id) REFERENCES produtos (id),
  CONSTRAINT fk_ava_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id)
);

CREATE TABLE mensagens (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  telefone VARCHAR(20) NULL,
  assunto VARCHAR(60) NOT NULL,
  mensagem VARCHAR(2000) NOT NULL,
  lida TINYINT(1) NOT NULL DEFAULT 0,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_msg_lida (lida, criado_em)
);

CREATE TABLE novidades (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  whatsapp VARCHAR(20) NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  token CHAR(43) NOT NULL UNIQUE COMMENT 'Usado no link de descadastro',
  consentimento_em DATETIME NOT NULL,
  cancelado_em DATETIME NULL
);

-- Programa de pontos: a regra em vigor fica em configuracoes e é copiada para o pedido no momento da compra.
ALTER TABLE pedidos ADD COLUMN pontos_cada INT UNSIGNED NULL COMMENT 'A cada tantos centavos em produtos...' AFTER total;
ALTER TABLE pedidos ADD COLUMN pontos_ganha INT UNSIGNED NULL COMMENT '...o cliente ganha tantos pontos' AFTER pontos_cada;

-- Cupom com dono só vale na conta dele.
ALTER TABLE cupons ADD COLUMN cliente_id INT UNSIGNED NULL;
ALTER TABLE cupons ADD CONSTRAINT fk_cupom_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id);

CREATE TABLE recompensas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  descricao VARCHAR(300) NULL,
  tipo ENUM('cupom','brinde') NOT NULL,
  pontos INT UNSIGNED NOT NULL,
  cupom_tipo ENUM('percentual','fixo') NULL,
  cupom_valor INT UNSIGNED NULL COMMENT 'Percentual inteiro ou centavos',
  cupom_minimo INT UNSIGNED NOT NULL DEFAULT 0,
  cupom_dias INT UNSIGNED NULL COMMENT 'Validade do cupom, a partir da troca',
  estoque INT UNSIGNED NULL COMMENT 'Vazio: sem limite',
  por_cliente INT UNSIGNED NULL COMMENT 'Quantas vezes cada cliente pode trocar',
  imagem VARCHAR(80) NULL,
  ordem INT NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT ck_rec_pontos CHECK (pontos > 0)
);

CREATE TABLE resgates (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo CHAR(8) NOT NULL UNIQUE,
  chave_envio CHAR(36) NOT NULL UNIQUE COMMENT 'Impede troca em dobro por duplo clique',
  cliente_id INT UNSIGNED NOT NULL,
  recompensa_id INT UNSIGNED NULL,
  nome VARCHAR(100) NOT NULL,
  tipo ENUM('cupom','brinde') NOT NULL,
  pontos INT UNSIGNED NOT NULL,
  cupom_id INT UNSIGNED NULL,
  status ENUM('pendente','entregue','cancelado') NOT NULL,
  funcionario_id INT UNSIGNED NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolvido_em DATETIME NULL,
  KEY ix_resg_status (status, id),
  CONSTRAINT fk_resg_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id),
  CONSTRAINT fk_resg_rec FOREIGN KEY (recompensa_id) REFERENCES recompensas (id) ON DELETE SET NULL,
  CONSTRAINT fk_resg_cupom FOREIGN KEY (cupom_id) REFERENCES cupons (id) ON DELETE SET NULL,
  CONSTRAINT fk_resg_func FOREIGN KEY (funcionario_id) REFERENCES funcionarios (id)
);

-- Extrato. O saldo é sempre a soma destas linhas.
CREATE TABLE pontos_movimentos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT UNSIGNED NOT NULL,
  tipo ENUM('compra','estorno','troca','troca_cancelada','ajuste') NOT NULL,
  pontos INT NOT NULL COMMENT 'Positivo entra, negativo sai',
  motivo VARCHAR(200) NULL,
  pedido_id INT UNSIGNED NULL,
  resgate_id INT UNSIGNED NULL,
  funcionario_id INT UNSIGNED NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_pontos_pedido (pedido_id),
  CONSTRAINT fk_pontos_cliente FOREIGN KEY (cliente_id) REFERENCES clientes (id),
  CONSTRAINT fk_pontos_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id),
  CONSTRAINT fk_pontos_resgate FOREIGN KEY (resgate_id) REFERENCES resgates (id),
  CONSTRAINT fk_pontos_func FOREIGN KEY (funcionario_id) REFERENCES funcionarios (id)
);

UPDATE perfis SET permissoes = JSON_ARRAY_APPEND(permissoes, '$', 'pontos.editar')
WHERE nome = 'Gerente' AND proprietario = 0 AND NOT JSON_CONTAINS(permissoes, '"pontos.editar"');

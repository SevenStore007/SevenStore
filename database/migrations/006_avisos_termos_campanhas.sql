-- Versão dos termos aceita por cada cliente e até onde a pessoa já leu os avisos dos pedidos.
ALTER TABLE clientes
  ADD COLUMN termos_versao CHAR(12) NULL COMMENT 'Código do texto dos termos e da privacidade que a pessoa aceitou' AFTER aceite_politica_em,
  ADD COLUMN avisos_vistos_ate INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Último registro de pedido_historico já visto';
UPDATE clientes SET avisos_vistos_ate = (SELECT COALESCE(MAX(id), 0) FROM pedido_historico);

-- Entrega feita pela loja: continua aparecendo ao lado dos Correios quando o Melhor Envio está ligado.
ALTER TABLE frete_regras ADD COLUMN entrega_propria TINYINT(1) NOT NULL DEFAULT 0 AFTER cep_fim;
ALTER TABLE pedidos ADD COLUMN entrega_propria TINYINT(1) NOT NULL DEFAULT 0 AFTER frete_prazo;

-- Mensagens enviadas a quem autorizou receber novidades.
CREATE TABLE campanhas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  assunto VARCHAR(120) NOT NULL,
  mensagem VARCHAR(2000) NOT NULL,
  cupom_codigo VARCHAR(30) NULL,
  link VARCHAR(300) NULL,
  por_email TINYINT(1) NOT NULL DEFAULT 0,
  por_whatsapp TINYINT(1) NOT NULL DEFAULT 0,
  funcionario_id INT UNSIGNED NOT NULL,
  cancelada_em DATETIME NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_camp_func FOREIGN KEY (funcionario_id) REFERENCES funcionarios (id)
);

CREATE TABLE campanha_envios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  campanha_id INT UNSIGNED NOT NULL,
  novidade_id INT UNSIGNED NOT NULL,
  canal ENUM('email','whatsapp') NOT NULL,
  status ENUM('pendente','enviado','falhou') NOT NULL DEFAULT 'pendente',
  enviado_em DATETIME NULL,
  UNIQUE KEY uq_envio (campanha_id, novidade_id, canal),
  KEY ix_envio_fila (canal, status, id),
  CONSTRAINT fk_env_camp FOREIGN KEY (campanha_id) REFERENCES campanhas (id) ON DELETE CASCADE,
  CONSTRAINT fk_env_nov FOREIGN KEY (novidade_id) REFERENCES novidades (id) ON DELETE CASCADE
);

UPDATE perfis SET permissoes = JSON_ARRAY_APPEND(permissoes, '$', 'novidades.enviar')
WHERE nome = 'Gerente' AND proprietario = 0 AND NOT JSON_CONTAINS(permissoes, '"novidades.enviar"');

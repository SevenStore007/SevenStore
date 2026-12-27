-- Usadas quando o site roda em funções (Vercel), onde não há disco permanente nem processo sempre ligado.
CREATE TABLE midias (
  nome VARCHAR(40) NOT NULL PRIMARY KEY COMMENT 'Mesmo nome do arquivo em /midia',
  dados MEDIUMBLOB NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE limites (
  chave CHAR(64) NOT NULL PRIMARY KEY COMMENT 'Hash de quem está sendo contado',
  contagem INT UNSIGNED NOT NULL,
  expira_em DATETIME NOT NULL,
  KEY ix_limites_expira (expira_em)
);

CREATE TABLE tarefas (
  nome VARCHAR(20) NOT NULL PRIMARY KEY,
  rodou_em DATETIME NOT NULL
);
INSERT INTO tarefas (nome, rodou_em) VALUES ('rotina', '2000-01-01'), ('limpeza', '2000-01-01');

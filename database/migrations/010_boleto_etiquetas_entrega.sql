-- Boleto como forma de pagamento, e o que é preciso para levar o pedido ao carrinho do Melhor Envio.
ALTER TABLE pedidos MODIFY COLUMN forma_pagamento ENUM('pix','credito','debito','dinheiro','boleto') NOT NULL;
ALTER TABLE pedidos ADD COLUMN frete_servico_id INT UNSIGNED NULL COMMENT 'Código do serviço no Melhor Envio; vazio nas regras do painel' AFTER frete_servico;
ALTER TABLE pedidos ADD COLUMN melhor_envio_id VARCHAR(40) NULL COMMENT 'Etiqueta deste pedido no carrinho do Melhor Envio' AFTER frete_servico_id;

INSERT INTO categorias (pai_id, nome, slug, ordem)
SELECT p.id, 'Luvas', 'luvas', (SELECT COALESCE(MAX(s.ordem), 0) + 1 FROM categorias s WHERE s.pai_id = p.id)
FROM categorias p WHERE p.slug = 'acessorios' AND p.pai_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM categorias c WHERE c.pai_id = p.id AND c.slug = 'luvas');

-- Entrega em Uberlândia com taxa fixa de R$ 15. Loja que já cadastrou a própria entrega fica como está.
INSERT INTO frete_regras (nome, cep_inicio, cep_fim, entrega_propria, valor, valor_kg_extra, prazo_min, prazo_max, ordem)
SELECT 'Entrega em Uberlândia', '38400000', '38439999', 1, 1500, 0, 1, 3, 0 FROM (SELECT COUNT(*) AS n FROM frete_regras WHERE entrega_propria = 1) r WHERE r.n = 0;

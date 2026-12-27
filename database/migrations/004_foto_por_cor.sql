-- Liga a foto a uma cor: ao escolher a cor na página do produto, a galeria mostra a foto certa.
ALTER TABLE produto_imagens ADD COLUMN cor_id INT UNSIGNED NULL;
ALTER TABLE produto_imagens ADD CONSTRAINT fk_img_cor FOREIGN KEY (cor_id) REFERENCES cores (id) ON DELETE SET NULL;

-- Sem confirmar, qualquer pessoa poderia abrir uma conta com o e-mail de outra. O que está ligado só ao e-mail
-- (inscrição nas novidades, mensagens e vendas registradas pela equipe) aparece apenas em contas confirmadas.
ALTER TABLE clientes ADD COLUMN email_confirmado_em DATETIME NULL AFTER email;
ALTER TABLE tokens MODIFY tipo ENUM('senha_cliente','senha_admin','confirmar_email') NOT NULL;

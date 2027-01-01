# O que falta configurar

## Antes do deploy

**Decidir e contratar**

- [ ] O domínio, como `sevenstore.com.br`.
- [ ] O plano Pro da Vercel (US$ 20 por mês), antes de abrir a loja. O plano grátis não permite uso comercial.
- [ ] Um limite de gasto no TiDB Cloud, para ter cópias de segurança de 14 dias em vez de 1.
- [ ] Um serviço de envio de e-mail (SMTP) no nome do domínio.
- [ ] A conta do Mercado Pago da empresa, verificada e com chave Pix.
- [ ] Se vai usar o Melhor Envio para calcular os Correios.

**Reunir os dados da loja**

- [ ] WhatsApp, e-mail, endereço, razão social e CNPJ.
- [ ] Links do Instagram e do TikTok, e o link do mapa.
- [ ] Marcas, produtos, fotos, pesos e medidas dos pacotes.
- [ ] Prazo da entrega em Uberlândia (está de 1 a 3 dias úteis) e, sem Melhor Envio, os valores por estado.
- [ ] Desconto no Pix e número de parcelas. Os 3% e as 6x são exemplos.
- [ ] Prazo de troca da loja.
- [ ] Regra dos pontos e prêmios. O valor inicial, 1 ponto a cada R$ 10, é um exemplo. Na loja publicada, o programa começa **desligado**. Se você copiar o catálogo do computador, ele vai do jeito que está lá: confira em **Pontos**.

**Revisar**

- [ ] Termos, privacidade, frete e trocas com um advogado. Os textos prontos são modelos.
- [ ] Com a Vercel e o TiDB, os dados dos clientes ficam em servidores nos Estados Unidos. A política de privacidade já avisa que isso pode acontecer. Peça para o advogado confirmar o texto.
- [ ] A categoria **Tabacaria**. A venda de cigarro eletrônico é proibida no Brasil, e a de produtos de tabaco pela internet também é restrita. Confirme com o advogado o que pode ser vendido ou oculte a categoria.
- [ ] Se o repositório no GitHub deve ficar privado.

## Durante o deploy

O passo a passo está em [Publicar com GitHub, Vercel e TiDB](DEPLOY-VERCEL.md).

- [ ] Levar o código para a branch `main` no GitHub.
- [ ] Criar o banco no TiDB Cloud e guardar a senha.
- [ ] Rodar `npm run preparar:producao` no computador.
- [ ] Importar o `.env.vercel` na Vercel e publicar.
- [ ] Ativar a verificação em duas etapas do painel.
- [ ] Guardar o `.env.vercel` e os códigos de recuperação em um gerenciador de senhas.

## Depois do deploy, antes de divulgar

- [ ] Se copiou o catálogo de exemplo, trocar ou apagar os produtos “(exemplo)”. Eles aparecem à venda.
- [ ] Preencher **Configurações** no painel. O WhatsApp é o primeiro: sem ele, os botões de WhatsApp levam à página de contato.
- [ ] Cadastrar produtos, banners e regras de frete. O catálogo do computador só vai junto se você responder `s` no `preparar:producao`.
- [ ] Conferir a regra **Entrega em Uberlândia**, que já vem criada com R$ 15.
- [ ] Decidir se vai aceitar boleto.
- [ ] Ligar as APIs de e-mail, Mercado Pago e Melhor Envio, seguindo [Configurar e-mail, pagamento e entrega](CONFIGURAR-SERVICOS.md), e testar em **Integrações**.
- [ ] Colocar o domínio e o `APP_URL`.
- [ ] Fazer uma compra real no Pix e outra no cartão, e devolver as duas.
- [ ] Testar os e-mails: criar conta, recuperar senha e fazer um pedido.
- [ ] Configurar SPF, DKIM e DMARC no domínio, para os e-mails não caírem no spam.
- [ ] Criar o acesso de cada funcionário, com o perfil certo.
- [ ] Restaurar um backup em outro lugar, para ter certeza de que funciona.

## Rotina depois de abrir

- [ ] Todo dia: pedidos pagos, trocas, mensagens e estoque baixo.
- [ ] Toda semana: conferir as cópias do banco no TiDB Cloud e o uso do mês.
- [ ] Todo mês: atualizar as dependências, e revisar quem tem acesso ao painel.

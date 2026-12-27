# Segurança

O que a loja faz para se proteger, onde isso está no código e o que depende de você.

| Risco | Proteção | Onde |
| --- | --- | --- |
| SQL injection | Valores sempre em consultas preparadas. Nomes de coluna e ordenação vêm de listas fixas. | `src/config/db.js`, `src/models` |
| XSS | Texto escapado nas páginas e política de conteúdo (CSP) sem scripts embutidos. | `src/views`, `src/middlewares/seguranca.js` |
| CSRF | Conferência da origem e token ligado à sessão em todo envio. | `src/middlewares/seguranca.js` |
| Senha vazada | Argon2id. Senhas novas têm pelo menos 10 caracteres. | `src/utils/cripto.js` |
| Adivinhar senha | Limite por IP e por conta. No painel, bloqueio de 15 minutos depois de 5 erros. | `src/middlewares/limites.js`, `src/models/Funcionario.js` |
| Invasão do painel | Verificação em duas etapas obrigatória, códigos de uso único e sessão separada da loja. | `src/controllers/admin/acesso.js` |
| Funcionário indo além do cargo | Permissão conferida no servidor em cada rota. Desativar alguém vale na hora. | `src/routes/admin.js` |
| Sessão roubada | Cookies `HttpOnly`, `Secure` e `SameSite`; o banco guarda só o hash; a sessão muda ao entrar. | `src/config/sessao.js` |
| Preço adulterado | O servidor recalcula produto, cupom, frete e total. O navegador só informa a escolha. | `src/services/pedidos.js` |
| Vender o que não tem | Estoque travado e baixado na mesma transação do pedido. | `src/models/Estoque.js` |
| Aviso de pagamento falso | Assinatura conferida, e o valor é consultado direto no Mercado Pago. | `src/services/mercadoPago.js` |
| Arquivo malicioso | Só JPG, PNG e WebP, sempre regravados. Metadados são removidos. | `src/services/imagens.js` |
| Ver pedido de outra pessoa | O pedido abre só para o dono da conta ou com um código secreto. | `src/controllers/loja/checkout.js` |
| Conta com o e-mail de outra pessoa | Dados ligados só ao e-mail aparecem apenas depois de confirmar o endereço. | `src/controllers/loja/conta.js` |
| Script escondido em nome de produto | Os dados para buscadores (JSON-LD) trocam `<` por código, e a CSP barra scripts embutidos. | `src/middlewares/locais.js` |
| Endereço trocado no navegador | O servidor consulta o CEP de novo e usa o resultado oficial. | `src/services/frete.js` |
| Planilha maliciosa | Células que começariam uma fórmula são neutralizadas no CSV. | `src/services/csv.js` |

**Cartão:** o cliente digita os dados na página do Mercado Pago. O site nunca recebe nem guarda número, validade ou código de segurança.

**Auditoria:** as ações do painel ficam registradas com pessoa, data, IP e o que mudou, sem senhas nem segredos.

## RLS (segurança por linha)

RLS existe em bancos que o navegador acessa direto, como o Supabase. O MySQL não tem esse recurso, e aqui ele não faz falta: o navegador nunca fala com o banco. Toda consulta passa pelo servidor, que filtra pelo dono do dado. Um teste confere que um cliente não alcança dados de outro.

No TiDB Cloud, o banco aceita conexões da internet, porque a Vercel não tem endereço fixo. A proteção é a senha longa, gerada por eles, e a conexão cifrada com certificado conferido. No deploy com Docker, o banco não tem porta aberta para a internet. Em outra hospedagem, libere o banco só para o servidor do site.

## Prompt injection

Prompt injection é um ataque contra sistemas com inteligência artificial: alguém esconde ordens em um texto e a IA obedece. **Este site não usa IA**, então não há o que atacar. Mensagens, avaliações e nomes são tratados só como texto.

Se um dia a loja ganhar um assistente, trate o que o cliente escreve como dado, nunca como ordem. O assistente não deve ter acesso ao painel, ao banco ou a segredos, e qualquer ação dele deve passar pelas mesmas permissões do site.

## Dados pessoais (LGPD)

- O cliente baixa os próprios dados e exclui a conta em **Minha conta**.
- Ao excluir, os pedidos continuam para fins fiscais, sem nome, contato ou endereço.
- Novidades só são enviadas a quem autorizou, e toda mensagem leva o link para cancelar.
- O aceite dos termos fica gravado com data e versão.
- Quem comprou sem conta pode pedir a exclusão: o botão fica no pedido já encerrado, no painel.
- Os modelos dos textos legais estão em `src/services/textosLegais.js`.

## O que depende de você

- Não compartilhar acessos: cada pessoa com a própria conta.
- Guardar o `.env` fora do Git e trocar as chaves se vazarem.
- Manter servidor e dependências atualizados. Para verificar:

```bash
npm audit --omit=dev
```

- Copiar os backups para fora do servidor.

Nenhum sistema é invulnerável. Se a loja crescer, contrate um teste de invasão independente.

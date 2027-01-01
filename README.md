# Seven Store

Loja virtual e painel administrativo da Seven Store, feitos em Node.js, Express, EJS e MySQL.

- **Loja:** catálogo com filtros, busca, carrinho, cupom, frete, Pix e cartão, compra pelo WhatsApp, conta do cliente, trocas e avaliações.
- **Painel (`/admin`):** vendas, pedidos, produtos, estoque, categorias, marcas, banners, promoções, cupons, frete, clientes, funcionários, permissões e auditoria.

| Guia | Para quem |
| --- | --- |
| [Rodar no VS Code](docs/RODAR-NO-VSCODE.md) | Quem vai abrir a loja no próprio computador |
| [Guia do painel](docs/PAINEL.md) | Quem cuida da loja no dia a dia |
| [Regras e requisitos](docs/REQUISITOS.md) | Quem quer a lista numerada de regras, requisitos funcionais e não funcionais |
| [Regras de negócio](docs/REGRAS.md) | Quem precisa saber como o sistema decide |
| [Modelo do banco](docs/BANCO.md) | Quem mexe no código |
| [Como testar](docs/TESTAR.md) | Quem vai conferir a loja, passo a passo |
| [O que falta configurar](docs/PENDENCIAS.md) | Quem vai abrir a loja |
| [Ligar o Pix e o cartão](docs/PAGAMENTOS.md) | Quem cuida do pagamento |
| [Entrega de 27/12](docs/ENTREGA-2.md) | Quem quer ver o teste de cada pedido |
| [Relatório da entrega anterior](docs/RELATORIO.md) | Quem quer saber o que mudou e o que vem depois |
| [Entrega de 01/01/2027 e respostas](docs/ENTREGA-4.md) | Alterações, dúvidas respondidas, plano de automação e acessibilidade |
| [Configurar e-mail, pagamento e entrega](docs/CONFIGURAR-SERVICOS.md) | Quem vai ligar SMTP, domínio, Mercado Pago e Melhor Envio |
| [Está pronto para a Vercel?](docs/ENTREGA-3.md) | O que mudou para publicar e o que falta |
| [Publicar com GitHub, Vercel e TiDB](docs/DEPLOY-VERCEL.md) | Quem vai colocar a loja no ar |
| [As APIs da loja](docs/APIS.md) | Quem vai ligar e-mail, pagamento e frete |
| [Colocar no ar com Docker](docs/DEPLOY.md) | Quem prefere um servidor próprio |
| [Segurança](docs/SEGURANCA.md) | Quem cuida da proteção da loja |

## Rodar no seu computador

Você precisa do Node.js 22 ou 24 e do MySQL 8. Se nunca fez isso, siga o [passo a passo no VS Code](docs/RODAR-NO-VSCODE.md).

```bash
npm ci
```

```bash
npm run preparar
```

```bash
npm run admin:criar
```

```bash
npm run dev
```

O `preparar` pede a senha do root do MySQL, cria o banco, o usuário e o `.env` com chaves novas, monta as tabelas e coloca produtos de exemplo, todos com “(exemplo)” no nome. Não existe senha padrão no painel.

A loja abre em <http://localhost:3000> e o painel em <http://localhost:3000/admin>. Para fazer cada parte à mão, copie `.env.example` para `.env`, preencha e use `npm run db:migrar` e `npm run db:exemplos`.

Sem chaves do Mercado Pago, o ambiente de desenvolvimento usa um **pagamento simulado**, com botões para aprovar ou recusar. Sem SMTP, os e-mails viram arquivos em `storage/emails`.

## Testes

Os testes usam um banco separado, `seven_store_test`, que é **apagado e recriado** a cada execução.

O `npm run preparar` já cria esse banco.

```bash
npm test
```

## Organização

| Pasta | O que tem |
| --- | --- |
| `src/models` | Consultas ao banco |
| `src/controllers` | O que cada página faz (`loja/` e `admin/`) |
| `src/views` | Páginas em EJS |
| `src/routes` | Endereços e a permissão exigida por cada um |
| `src/services` | Pedidos, preços, frete, pagamento, e-mail, imagens e auditoria |
| `src/middlewares` | Segurança, limites de tentativas, sessão e erros |
| `database/migrations` | Estrutura do banco, aplicada em ordem |
| `public` | CSS, JavaScript, fontes e ícones |
| `tests` | Testes de unidade e de integração |

Dinheiro é guardado em centavos inteiros. Datas são guardadas em UTC e mostradas no horário de Brasília.

## O que preencher antes de abrir a loja

O painel mostra essa lista na tela inicial enquanto faltar algo.

- WhatsApp, e-mail, endereço, horário, CNPJ, Instagram e TikTok, em **Configurações**.
- Textos das políticas de privacidade, frete e trocas.
- Marcas, produtos, fotos e regras de frete reais.
- Desconto no Pix (3%) e parcelas (6x), que hoje são valores de exemplo.
- Chaves do Mercado Pago e do e-mail, no `.env`.

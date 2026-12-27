# Modelo do banco

MySQL 8 ou TiDB. A estrutura fica em `database/migrations`, aplicada em ordem por `npm run db:migrar`. Nunca edite uma migração já aplicada: crie outra.

## Convenções

- Dinheiro em centavos, em número inteiro.
- Datas em UTC. O site mostra no horário de Brasília.
- Produto excluído fica marcado em `excluido_em`, para os pedidos antigos continuarem corretos.
- O estoque vive em `produto_variacoes` e só muda junto com um registro em `estoque_movimentos`.

## Acesso e equipe

| Tabela | O que guarda | Ligada a |
| --- | --- | --- |
| `funcionarios` | Quem entra no painel: contato, cargo, admissão, senha (hash) e verificação em duas etapas | `perfis` |
| `perfis` | Proprietário, gerente, vendedor e estoquista, com as permissões de cada um | Nenhuma |
| `auditoria` | Quem fez o quê, quando, de onde, com o antes e o depois | `funcionarios` |
| `sessoes` | Sessões da loja e do painel, pelo hash do identificador | Nenhuma |
| `tokens` | Links de uso único: criar senha, recuperar senha e confirmar e-mail | Nenhuma |

## Clientes

| Tabela | O que guarda | Ligada a |
| --- | --- | --- |
| `clientes` | Conta do cliente, termos aceitos e avisos já lidos | Nenhuma |
| `enderecos` | Endereços salvos | `clientes` |

## Catálogo

| Tabela | O que guarda | Ligada a |
| --- | --- | --- |
| `categorias` | Categorias e subcategorias (`pai_id`), na ordem do menu | `categorias` |
| `marcas` | Marcas, com a opção de aparecer no menu de Tênis | Nenhuma |
| `cores` | Nome e amostra | Nenhuma |
| `tamanhos` | Tamanhos e a ordem deles | Nenhuma |
| `produtos` | Dados, preços, custo, pacote e marcações do produto | `categorias`, `marcas` |
| `produto_imagens` | Até 5 fotos, com ordem e cor opcional | `cores`, `produtos` |
| `produto_variacoes` | Uma linha por tamanho e cor, com estoque e mínimo | `cores`, `produtos`, `tamanhos` |
| `promocoes` | Descontos por período na loja toda, em uma categoria ou em uma marca | `categorias`, `marcas` |

## Vendas

| Tabela | O que guarda | Ligada a |
| --- | --- | --- |
| `pedidos` | Comprador, endereço, valores, status e rastreio | `clientes`, `cupons`, `funcionarios` |
| `pedido_itens` | Peças do pedido, com nome, preço e custo do momento da venda | `pedidos`, `produto_variacoes`, `produtos` |
| `pedido_historico` | Andamento do pedido | `pedidos` |
| `pagamentos` | Cobranças no provedor. Nunca tem dados de cartão | `pedidos` |
| `estoque_movimentos` | Cada entrada, saída, ajuste, venda e devolução, com o saldo | `funcionarios`, `pedidos`, `produto_variacoes` |
| `devolucoes` | Trocas e devoluções | `funcionarios`, `pedidos` |
| `devolucao_itens` | Peças de cada solicitação e a que saiu na troca | `devolucoes`, `pedido_itens`, `produto_variacoes` |
| `cupons` | Código, desconto, validade, mínimo e limite | Nenhuma |
| `frete_regras` | Valores e prazos por estado, CEP e peso | Nenhuma |

## Conteúdo e relacionamento

| Tabela | O que guarda | Ligada a |
| --- | --- | --- |
| `configuracoes` | Dados da loja, pagamento, frete e políticas | Nenhuma |
| `banners` | Imagens, link, ordem e período | Nenhuma |
| `avaliacoes` | Nota, texto, situação e resposta da loja | `clientes`, `pedidos`, `produtos` |
| `mensagens` | Mensagens do formulário de contato | Nenhuma |
| `novidades` | Inscritos, com data do consentimento | Nenhuma |
| `campanhas` | Mensagens enviadas a quem autorizou novidades | `funcionarios` |
| `campanha_envios` | Situação do envio para cada pessoa, por canal | `campanhas`, `novidades` |
| `avisos_estoque` | Quem pediu para saber quando uma peça chegar | `produtos`, `produto_variacoes` |
| `recompensas` | Cupons e brindes que podem ser trocados por pontos | Nenhuma |
| `resgates` | Cada troca feita, com código e situação | `clientes`, `cupons`, `funcionarios`, `recompensas` |
| `pontos_movimentos` | Extrato de pontos. O saldo é a soma das linhas | `clientes`, `funcionarios`, `pedidos`, `resgates` |
| `midias` | Fotos do site, só quando ele roda na Vercel | Nenhuma |
| `limites` | Contagem do limite de tentativas, só na Vercel | Nenhuma |
| `tarefas` | Última vez que cada rotina rodou, só na Vercel | Nenhuma |

## Visões

- `vw_precos`: o preço final de cada produto, já com promoção.
- `vw_catalogo`: só o que o cliente pode ver. As páginas da loja leem daqui, então produto oculto não vaza.

## Como as vendas se ligam

```mermaid
erDiagram
  categorias ||--o{ produtos : agrupa
  marcas |o--o{ produtos : identifica
  produtos ||--o{ produto_imagens : tem
  produtos ||--o{ produto_variacoes : "tamanho e cor"
  clientes |o--o{ pedidos : faz
  funcionarios |o--o{ pedidos : "registra (venda manual)"
  cupons |o--o{ pedidos : desconta
  pedidos ||--|{ pedido_itens : contem
  produto_variacoes ||--o{ pedido_itens : vendida
  pedidos ||--o{ pagamentos : cobra
  pedidos ||--o{ pedido_historico : registra
  pedidos ||--o{ devolucoes : recebe
  devolucoes ||--|{ devolucao_itens : contem
  produto_variacoes ||--o{ estoque_movimentos : movimenta
```

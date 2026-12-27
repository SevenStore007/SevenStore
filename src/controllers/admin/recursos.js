// Definição dos cadastros simples: campos, validação e colunas da lista. As telas são geradas a partir daqui.
import * as Catalogo from '../../models/Catalogo.js';
import { q } from '../../config/db.js';
import { sugestoes } from '../../services/links.js';
import { brl, cep, dataHora, paraCampoData, reais, slug, UFS } from '../../utils/formatos.js';
import { ErroNegocio } from '../../utils/erros.js';
import { cepOpcional, dataHoraOpcional, dinheiro, dinheiroOpcional, idOpcional, inteiro, inteiroOpcional, linkSeguro, marcado, texto, textoOpcional, z } from '../../utils/validacao.js';

const nomes = lista => lista.map(x => [x.id, x.pai ? `${x.pai}: ${x.nome}` : x.nome]);
const periodo = l => [l.inicio && `de ${dataHora(l.inicio)}`, l.fim && `até ${dataHora(l.fim)}`].filter(Boolean).join(' ') || 'Sem prazo';
const situacao = {
  titulo: 'Situação',
  valor: l => !l.ativo ? 'Inativo' : l.fim && new Date(l.fim) <= new Date() ? 'Encerrado' : l.inicio && new Date(l.inicio) > new Date() ? 'Agendado' : 'Ativo'
};
const comSlug = d => ({ ...d, slug: slug(d.nome) || 'item' });
const ativo = { nome: 'ativo', rotulo: 'Ativo', tipo: 'marcar', esquema: marcado, padrao: true };
const inicioFim = [
  { nome: 'inicio', rotulo: 'Começa em', tipo: 'datetime-local', opcional: true, esquema: dataHoraOpcional, formato: paraCampoData, classe: 'c3' },
  { nome: 'fim', rotulo: 'Termina em', tipo: 'datetime-local', opcional: true, dica: 'Nessa hora ele sai do site sozinho. O cadastro continua aqui.', esquema: dataHoraOpcional, formato: paraCampoData, classe: 'c3' }
];
const fimDepois = d => { if (d.inicio && d.fim && d.fim <= d.inicio) throw new ErroNegocio('Confira as datas.', { campos: { fim: 'Precisa ser depois do início.' } }); };

export const RECURSOS = [
  {
    chave: 'categorias', titulo: 'Categorias e menu', singular: 'categoria', permissao: 'catalogo.editar', tabela: 'categorias', ordenavel: true, grupo: 'pai_id',
    ajuda: 'A ordem daqui é a ordem do menu Produtos. Subcategorias aparecem dentro da categoria.',
    listar: Catalogo.categorias,
    colunas: [{ titulo: 'Nome', valor: l => l.pai_id ? `└ ${l.nome}` : l.nome, forte: l => !l.pai_id }, { titulo: 'Endereço', valor: l => l.pai_id ? `/categoria/${l.pai_slug}/${l.slug}` : `/categoria/${l.slug}` }, { titulo: 'Submenu', valor: l => l.usa_marcas ? 'Marcas' : l.pai_id ? '' : 'Subcategorias' }, situacao],
    campos: [
      { nome: 'nome', rotulo: 'Nome', esquema: texto(80), classe: 'c3' },
      { nome: 'pai_id', rotulo: 'Fica dentro de', tipo: 'select', vazio: 'Nenhuma (categoria principal)', opcional: true, esquema: idOpcional, opcoes: async item => nomes((await Catalogo.categorias()).filter(c => !c.pai_id && c.id !== item?.id)), classe: 'c3' },
      { nome: 'texto_ver_todos', rotulo: 'Texto do link final', opcional: true, esquema: textoOpcional(80), dica: 'Por exemplo: Ver todas as camisas.' },
      { nome: 'usa_marcas', rotulo: 'No menu, esta categoria abre por marcas (como Tênis) em vez de subcategorias', tipo: 'marcar', esquema: marcado }, ativo
    ],
    async preparar(d, atual) {
      if (d.pai_id) {
        const [pai] = await q('SELECT pai_id FROM categorias WHERE id = ?', [d.pai_id]);
        if (!pai || pai.pai_id) throw new ErroNegocio('Escolha uma categoria principal.', { campos: { pai_id: 'Escolha uma categoria principal.' } });
        if (atual && (await q('SELECT id FROM categorias WHERE pai_id = ? LIMIT 1', [atual.id])).length) throw new ErroNegocio('Essa categoria tem subcategorias e precisa continuar como principal.', { campos: { pai_id: 'Tem subcategorias.' } });
        const usada = atual && atual.pai_id !== d.pai_id && (await q('SELECT id FROM produtos WHERE categoria_id = ? OR subcategoria_id = ? LIMIT 1', [atual.id, atual.id])).length;
        if (usada) throw new ErroNegocio('Há produtos nessa categoria. Mude os produtos antes de movê-la.', { campos: { pai_id: 'Há produtos nela.' } });
      }
      return atual ? d : comSlug(d);
    }
  },
  {
    chave: 'marcas', titulo: 'Marcas', singular: 'marca', permissao: 'catalogo.editar', tabela: 'marcas', ordenavel: true, listar: Catalogo.marcas,
    colunas: [{ titulo: 'Nome', valor: l => l.nome, forte: () => true }, { titulo: 'No menu', valor: l => l.no_menu ? 'Sim' : 'Não' }, situacao],
    campos: [{ nome: 'nome', rotulo: 'Nome', esquema: texto(80) }, { nome: 'no_menu', rotulo: 'Mostrar no menu, dentro das categorias que abrem por marca (hoje, Tênis)', tipo: 'marcar', esquema: marcado }, ativo],
    preparar: (d, atual) => atual ? d : comSlug(d)
  },
  {
    chave: 'cores', titulo: 'Cores', singular: 'cor', permissao: 'catalogo.editar', tabela: 'cores', ordenavel: true, listar: Catalogo.cores,
    colunas: [{ titulo: 'Cor', cor: l => l.hex, valor: l => l.nome, forte: () => true }, { titulo: 'Código', valor: l => l.hex }],
    campos: [
      { nome: 'nome', rotulo: 'Nome', esquema: texto(60), classe: 'c4' },
      { nome: 'hex', rotulo: 'Amostra', tipo: 'color', padrao: '#0b0b0b', esquema: z.string().regex(/^#[0-9a-f]{6}$/i, 'Escolha uma cor.'), classe: 'c2' }],
    preparar: (d, atual) => atual ? d : comSlug(d)
  },
  {
    chave: 'tamanhos', titulo: 'Tamanhos', singular: 'tamanho', permissao: 'catalogo.editar', tabela: 'tamanhos', ordenavel: true, listar: Catalogo.tamanhos,
    colunas: [{ titulo: 'Tamanho', valor: l => l.nome, forte: () => true }], campos: [{ nome: 'nome', rotulo: 'Nome', esquema: texto(20), dica: 'Por exemplo: GG, 42 ou Único.' }],
    preparar: (d, atual) => atual ? d : comSlug(d)
  },
  {
    chave: 'banners', titulo: 'Banners da página inicial', singular: 'banner', permissao: 'conteudo.editar', tabela: 'banners', ordenavel: true,
    ajuda: 'O site mostra até 3 banners ativos, nesta ordem.', listar: () => q('SELECT * FROM banners ORDER BY ordem, id'),
    colunas: [{ titulo: 'Imagem', imagem: l => l.imagem, valor: () => '' }, { titulo: 'Título', valor: l => l.titulo, forte: () => true }, { titulo: 'Link', valor: l => l.link }, { titulo: 'Período', valor: periodo }, situacao],
    arquivos: [
      { nome: 'imagem', tipo: 'banner', rotulo: 'Imagem para computador', dica: '1920 x 720 pixels, JPG, PNG ou WebP, até 8 MB.', obrigatorio: true },
      { nome: 'imagem_celular', tipo: 'bannerCelular', rotulo: 'Imagem para celular', dica: '1080 x 720 pixels (mais larga do que alta). Sem ela, o celular recorta a imagem de computador.' }],
    campos: [
      { nome: 'titulo', rotulo: 'Título', esquema: texto(120), dica: 'Lido por quem usa leitor de tela. Descreva o que está escrito na imagem.' },
      { nome: 'link', rotulo: 'Ao clicar, abre', esquema: linkSeguro, padrao: '/produtos', sugestoes, dica: 'Escolha na lista ou escreva um caminho, como /lancamentos. Veja todos em Endereços do site.' }, ...inicioFim, ativo],
    preparar: d => { fimDepois(d); return d; }
  },
  {
    chave: 'cupons', titulo: 'Cupons', singular: 'cupom', permissao: 'cupons.editar', tabela: 'cupons', listar: () => q('SELECT * FROM cupons WHERE cliente_id IS NULL ORDER BY ativo DESC, id DESC'),
    colunas: [
      { titulo: 'Código', valor: l => l.codigo, forte: () => true }, { titulo: 'Desconto', valor: l => l.tipo === 'percentual' ? `${l.valor}%` : brl(l.valor) },
      { titulo: 'Compra mínima', valor: l => l.minimo ? brl(l.minimo) : 'Sem mínimo' }, { titulo: 'Usos', valor: l => `${l.usos}${l.limite_uso === null ? '' : ` de ${l.limite_uso}`}` }, { titulo: 'Período', valor: periodo }, situacao],
    campos: [
      { nome: 'codigo', rotulo: 'Código', esquema: z.preprocess(v => String(v || '').trim().toUpperCase(), z.string().regex(/^[A-Z0-9_-]{3,30}$/, 'De 3 a 30 letras ou números, sem espaço.')), classe: 'c6' },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: async () => [['percentual', 'Percentual'], ['fixo', 'Valor fixo']], esquema: z.enum(['percentual', 'fixo']), classe: 'c3' },
      { nome: 'valor', rotulo: 'Desconto', esquema: dinheiro(1), dica: '10 para 10%, ou 20,00 para R$ 20,00.', formato: (v, item) => item?.tipo === 'percentual' ? v : reais(v), classe: 'c3' },
      { nome: 'minimo', rotulo: 'Compra mínima (R$)', opcional: true, esquema: dinheiroOpcional, formato: v => v ? reais(v) : '', classe: 'c3' },
      { nome: 'limite_uso', rotulo: 'Limite de usos', opcional: true, esquema: inteiroOpcional(1, 1000000), dica: 'Vazio: sem limite.', classe: 'c3' }, ...inicioFim, ativo],
    preparar(d) {
      fimDepois(d);
      const r = { ...d, minimo: d.minimo || 0 };
      if (d.tipo === 'percentual') {
        if (d.valor % 100 || d.valor > 9000) throw new ErroNegocio('Confira o desconto.', { campos: { valor: 'Use um número inteiro de 1 a 90.' } });
        r.valor = d.valor / 100;
      }
      return r;
    }
  },
  {
    chave: 'recompensas', titulo: 'Prêmios do programa de pontos', singular: 'prêmio', permissao: 'pontos.editar', tabela: 'recompensas', ordenavel: true,
    ajuda: 'O que os clientes podem pegar com os pontos. A regra dos pontos e o botão de desligar ficam em Pontos.', listar: () => q('SELECT * FROM recompensas ORDER BY ordem, id'),
    colunas: [
      { titulo: 'Prêmio', valor: l => l.nome, forte: () => true }, { titulo: 'Tipo', valor: l => l.tipo === 'brinde' ? 'Brinde' : `Cupom de ${l.cupom_tipo === 'percentual' ? `${l.cupom_valor}%` : brl(l.cupom_valor)}` },
      { titulo: 'Pontos', valor: l => l.pontos }, { titulo: 'Restam', valor: l => l.estoque === null ? 'Sem limite' : l.estoque }, situacao],
    arquivos: [{ nome: 'imagem', tipo: 'produto', rotulo: 'Foto (opcional)', dica: 'Quadrada, JPG, PNG ou WebP. Sem foto, o cupom mostra o valor do desconto.' }],
    campos: [
      { nome: 'nome', rotulo: 'Nome', esquema: texto(100), classe: 'c4' }, { nome: 'pontos', rotulo: 'Custa (pontos)', tipo: 'number', esquema: inteiro(1, 1000000), classe: 'c2' },
      { nome: 'descricao', rotulo: 'Descrição', opcional: true, esquema: textoOpcional(300), dica: 'No brinde, diga como a pessoa recebe. Por exemplo: retire na loja.' },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: async () => [['cupom', 'Cupom de desconto'], ['brinde', 'Brinde']], esquema: z.enum(['cupom', 'brinde']), classe: 'c2' },
      { nome: 'estoque', rotulo: 'Quantidade disponível', opcional: true, esquema: inteiroOpcional(0, 1000000), dica: 'Vazio: sem limite.', classe: 'c2' },
      { nome: 'por_cliente', rotulo: 'Limite por cliente', opcional: true, esquema: inteiroOpcional(1, 1000), dica: 'Vazio: sem limite.', classe: 'c2' },
      { nome: 'cupom_tipo', rotulo: 'Cupom: tipo', tipo: 'select', opcional: true, vazio: 'Não é cupom', opcoes: async () => [['percentual', 'Percentual'], ['fixo', 'Valor fixo']], esquema: z.preprocess(v => v || null, z.enum(['percentual', 'fixo']).nullable()), classe: 'c3' },
      { nome: 'cupom_valor', rotulo: 'Cupom: desconto', opcional: true, esquema: dinheiroOpcional, dica: '10 para 10%, ou 20,00 para R$ 20,00.', formato: (v, item) => v === null ? '' : item?.cupom_tipo === 'percentual' ? v : reais(v), classe: 'c3' },
      { nome: 'cupom_minimo', rotulo: 'Cupom: compra mínima (R$)', opcional: true, esquema: dinheiroOpcional, formato: v => v ? reais(v) : '', classe: 'c3' },
      { nome: 'cupom_dias', rotulo: 'Cupom: vale por (dias)', tipo: 'number', opcional: true, esquema: inteiroOpcional(1, 730), dica: 'Contados a partir da troca.', classe: 'c3' }, ativo],
    preparar(d) {
      if (d.tipo === 'brinde') return { ...d, cupom_tipo: null, cupom_valor: null, cupom_minimo: 0, cupom_dias: null };
      const falta = { cupom_tipo: 'Escolha o tipo.', cupom_valor: 'Informe o desconto.', cupom_dias: 'Informe a validade.' };
      const campos = Object.fromEntries(Object.entries(falta).filter(([c]) => !d[c]));
      if (Object.keys(campos).length) throw new ErroNegocio('Complete os dados do cupom.', { campos });
      const r = { ...d, cupom_minimo: d.cupom_minimo || 0 };
      if (d.cupom_tipo === 'percentual') {
        if (d.cupom_valor % 100 || d.cupom_valor > 9000) throw new ErroNegocio('Confira o desconto.', { campos: { cupom_valor: 'Use um número inteiro de 1 a 90.' } });
        r.cupom_valor = d.cupom_valor / 100;
      }
      return r;
    }
  },
  {
    chave: 'promocoes', titulo: 'Promoções', singular: 'promoção', permissao: 'cupons.editar', tabela: 'promocoes', ajuda: 'O desconto vale sobre o preço cheio. Se o produto também tem preço promocional, o cliente paga o menor dos dois.',
    listar: () => q('SELECT p.*, c.nome AS categoria, m.nome AS marca FROM promocoes p LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN marcas m ON m.id = p.marca_id ORDER BY p.ativo DESC, p.id DESC'),
    colunas: [{ titulo: 'Nome', valor: l => l.nome, forte: () => true }, { titulo: 'Desconto', valor: l => `${l.percentual}%` }, { titulo: 'Vale para', valor: l => l.alvo === 'todos' ? 'Toda a loja' : l.categoria || l.marca }, { titulo: 'Período', valor: periodo }, situacao],
    campos: [
      { nome: 'nome', rotulo: 'Nome', esquema: texto(100), classe: 'c4' }, { nome: 'percentual', rotulo: 'Desconto (%)', tipo: 'number', esquema: inteiro(1, 90), classe: 'c2' },
      { nome: 'alvo', rotulo: 'Vale para', tipo: 'select', opcoes: async () => [['todos', 'Toda a loja'], ['categoria', 'Uma categoria'], ['marca', 'Uma marca']], esquema: z.enum(['todos', 'categoria', 'marca']), classe: 'c2' },
      { nome: 'categoria_id', rotulo: 'Categoria', tipo: 'select', vazio: 'Escolha se for por categoria', opcional: true, esquema: idOpcional, opcoes: async () => nomes(await Catalogo.categorias()), classe: 'c2' },
      { nome: 'marca_id', rotulo: 'Marca', tipo: 'select', vazio: 'Escolha se for por marca', opcional: true, esquema: idOpcional, opcoes: async () => nomes(await Catalogo.marcas()), classe: 'c2' }, ...inicioFim, ativo],
    preparar(d) {
      fimDepois(d);
      const campo = { categoria: 'categoria_id', marca: 'marca_id' }[d.alvo];
      if (campo && !d[campo]) throw new ErroNegocio('Escolha onde a promoção vale.', { campos: { [campo]: 'Escolha uma opção.' } });
      return { ...d, categoria_id: campo === 'categoria_id' ? d.categoria_id : null, marca_id: campo === 'marca_id' ? d.marca_id : null };
    }
  },
  {
    chave: 'frete', titulo: 'Regras de frete', singular: 'regra de frete', permissao: 'frete.editar', tabela: 'frete_regras', ordenavel: true,
    ajuda: 'Cada regra que atende o CEP do cliente vira uma opção de envio. Com o Melhor Envio ligado em Configurações, os Correios vêm dele e daqui só aparecem as entregas feitas pela loja.',
    listar: () => q('SELECT * FROM frete_regras ORDER BY ordem, id'),
    colunas: [
      { titulo: 'Nome', valor: l => `${l.nome}${l.entrega_propria ? ' (entrega da loja)' : ''}`, forte: () => true }, { titulo: 'Onde', valor: l => l.ufs?.replaceAll(',', ', ') || (l.cep_inicio ? `${cep(l.cep_inicio)} a ${cep(l.cep_fim)}` : 'Todo o Brasil') },
      { titulo: 'Valor', valor: l => l.valor ? brl(l.valor) : 'Grátis' }, { titulo: 'Grátis acima de', valor: l => l.gratis_acima === null ? '' : brl(l.gratis_acima) }, { titulo: 'Prazo', valor: l => `${l.prazo_min} a ${l.prazo_max} dias úteis` }, situacao],
    campos: [
      { nome: 'nome', rotulo: 'Nome mostrado ao cliente', esquema: texto(80), dica: 'Por exemplo: Entrega padrão.' },
      { nome: 'ufs', rotulo: 'Estados', opcional: true, dica: 'Siglas separadas por vírgula, como SP,RJ. Vazio: todo o Brasil.',
        esquema: z.preprocess(v => String(v || '').toUpperCase().split(/[\s,;]+/).filter(Boolean), z.array(z.enum(UFS, 'Há uma sigla de estado errada.')).max(27)).transform(l => [...new Set(l)].join(',') || null) },
      { nome: 'cep_inicio', rotulo: 'CEP inicial', opcional: true, esquema: cepOpcional, classe: 'c2' }, { nome: 'cep_fim', rotulo: 'CEP final', opcional: true, esquema: cepOpcional, classe: 'c2' },
      { nome: 'entrega_propria', rotulo: 'Entrega feita pela loja (entregador próprio, Uber ou 99)', tipo: 'marcar', esquema: marcado },
      { nome: 'peso_max_g', rotulo: 'Peso máximo (g)', opcional: true, esquema: inteiroOpcional(1, 100000), classe: 'c2' },
      { nome: 'valor', rotulo: 'Valor (R$)', esquema: dinheiro(0), formato: reais, classe: 'c2' }, { nome: 'valor_kg_extra', rotulo: 'Por kg extra (R$)', opcional: true, esquema: dinheiroOpcional, formato: v => v ? reais(v) : '', dica: 'Acima do primeiro quilo.', classe: 'c2' },
      { nome: 'gratis_acima', rotulo: 'Grátis acima de (R$)', opcional: true, esquema: dinheiroOpcional, formato: reais, classe: 'c2' },
      { nome: 'prazo_min', rotulo: 'Prazo mínimo (dias úteis)', tipo: 'number', esquema: inteiro(0, 90), classe: 'c3' }, { nome: 'prazo_max', rotulo: 'Prazo máximo (dias úteis)', tipo: 'number', esquema: inteiro(0, 90), classe: 'c3' }, ativo],
    preparar(d) {
      if (d.prazo_max < d.prazo_min) throw new ErroNegocio('Confira o prazo.', { campos: { prazo_max: 'Precisa ser igual ou maior que o mínimo.' } });
      if (Boolean(d.cep_inicio) !== Boolean(d.cep_fim) || d.cep_inicio > d.cep_fim) throw new ErroNegocio('Confira a faixa de CEP.', { campos: { cep_fim: 'Preencha o início e o fim, em ordem.' } });
      return { ...d, valor_kg_extra: d.valor_kg_extra || 0 };
    }
  }
];

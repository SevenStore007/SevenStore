import { enderecosDoSite } from '../../services/links.js';
import * as Configuracao from '../../models/Configuracao.js';
import * as Auditoria from '../../models/Auditoria.js';
import * as Estoque from '../../models/Estoque.js';
import * as Funcionario from '../../models/Funcionario.js';
import * as Pedido from '../../models/Pedido.js';
import * as Relatorio from '../../models/Relatorio.js';
import { provedor } from '../../services/pagamentos.js';
import { configurado as temEmail } from '../../services/email.js';
import { enviarCsv } from '../../services/csv.js';
import { naoEncontrado } from '../../utils/erros.js';
import { dataHora, deCampoData, FORMAS_PAGAMENTO, hojeLocal, ORIGENS, reais, STATUS_PEDIDO } from '../../utils/formatos.js';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const dataValida = t => typeof t === 'string' && DATA.test(t) && !Number.isNaN(Date.parse(t));

/** Período pedido, em dias de Brasília. Padrão: últimos 30 dias. Máximo: 2 anos. */
export function lerPeriodo(query) {
  let ate = dataValida(query.ate) ? query.ate : hojeLocal();
  let de = dataValida(query.de) ? query.de : new Date(Date.parse(ate) - 29 * 864e5).toISOString().slice(0, 10);
  if (de > ate) [de, ate] = [ate, de];
  const minimo = new Date(Date.parse(ate) - 731 * 864e5).toISOString().slice(0, 10);
  return { de: de < minimo ? minimo : de, ate, agrupar: ['dia', 'semana', 'mes'].includes(query.agrupar) ? query.agrupar : 'dia' };
}

export async function inicio(req, res) {
  const { pode } = res.locals;
  const cfg = await Configuracao.carregar();
  const comum = {
    titulo: 'Visão geral',
    pendencias: pode('configuracoes.editar') ? [...Configuracao.pendencias(cfg), ...(provedor() === 'mercadopago' ? [] : ['Chaves do Mercado Pago (.env)']), ...(temEmail ? [] : ['Servidor de e-mail (.env)'])] : [],
    baixos: pode('estoque.ver') ? await Estoque.baixos(8) : [],
    aSeparar: pode('pedidos.ver') ? (await Pedido.listar({ status: 'pago' })).total : 0
  };
  if (!pode('relatorios.ver')) return res.render('admin/inicio', { ...comum, relatorio: null });
  const p = lerPeriodo(req.query);
  const [resumo, serie, status, vendidos, cupons, equipe, origens, margem] = await Promise.all([
    Relatorio.resumo(p), Relatorio.serie(p), Relatorio.porStatus(p), Relatorio.maisVendidos(p), Relatorio.cuponsUsados(p), Relatorio.porFuncionario(p), Relatorio.porOrigem(p),
    pode('custos.ver') ? Relatorio.margem(p) : null
  ]);
  res.render('admin/inicio', { ...comum, relatorio: { ...p, resumo, serie, status, vendidos, cupons, equipe, origens, margem } });
}

export async function exportar(req, res) {
  const p = lerPeriodo(req.query), sufixo = `${p.de}-a-${p.ate}`;
  const relatorios = {
    async vendas() {
      const dinheiro = ['subtotal', 'desconto_cupom', 'desconto_pix', 'desconto_manual', 'frete', 'total'];
      return [{ codigo: 'Pedido', criado_em: 'Criado em', pago_em: 'Pago em', status: 'Status', origem: 'Origem', nome: 'Cliente', subtotal: 'Produtos', desconto_cupom: 'Desconto cupom', desconto_pix: 'Desconto Pix', desconto_manual: 'Desconto manual', frete: 'Frete', total: 'Total', forma_pagamento: 'Pagamento', cupom_codigo: 'Cupom', funcionario: 'Vendido por' },
        (await Relatorio.vendas(p)).map(l => ({ ...l, criado_em: dataHora(l.criado_em), pago_em: dataHora(l.pago_em), status: STATUS_PEDIDO[l.status], origem: ORIGENS[l.origem], forma_pagamento: FORMAS_PAGAMENTO[l.forma_pagamento], ...Object.fromEntries(dinheiro.map(k => [k, reais(l[k])])) }))];
    },
    'mais-vendidos': async () => [{ nome: 'Produto', pecas: 'Peças', total: 'Total' }, (await Relatorio.maisVendidos(p, 500)).map(l => ({ ...l, total: reais(l.total) }))],
    cupons: async () => [{ codigo: 'Cupom', pedidos: 'Pedidos', desconto: 'Desconto dado', total: 'Total vendido' }, (await Relatorio.cuponsUsados(p)).map(l => ({ ...l, desconto: reais(l.desconto), total: reais(l.total) }))],
    'estoque-baixo': async () => [{ nome: 'Produto', tamanho: 'Tamanho', cor: 'Cor', estoque: 'Estoque', estoque_minimo: 'Mínimo' }, await Estoque.baixos(5000)]
  };
  if (!Object.hasOwn(relatorios, req.params.tipo)) throw naoEncontrado();
  const [colunas, linhas] = await relatorios[req.params.tipo]();
  enviarCsv(res, `${req.params.tipo}-${sufixo}`, colunas, linhas);
}

export const intervalo = query => ({
  de: dataValida(query.de) ? deCampoData(`${query.de}T00:00`) : null,
  ate: dataValida(query.ate) ? new Date(deCampoData(`${query.ate}T00:00`).getTime() + 864e5) : null
});

export async function auditoria(req, res) {
  const pagina = Math.max(parseInt(req.query.pagina, 10) || 1, 1);
  const entidades = await Auditoria.entidades();
  const r = await Auditoria.listar({ funcionario: Number(req.query.funcionario) || null, entidade: entidades.includes(req.query.entidade) ? req.query.entidade : '', ...intervalo(req.query), pagina });
  res.render('admin/auditoria', { titulo: 'Auditoria', ...r, pagina, entidades, equipe: await Funcionario.listar(), query: req.query });
}

export const links = async (req, res) => res.render('admin/links', { titulo: 'Endereços do site', grupos: await enderecosDoSite() });

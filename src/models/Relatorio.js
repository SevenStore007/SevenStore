// Números do painel. Período em dias do calendário de Brasília; o banco guarda UTC.
import { q, um } from '../config/db.js';
import { VENDIDAS } from './Produto.js';

const VENDIDO = "p.status IN ('pago','em_separacao','enviado','entregue')";
const LOCAL = "CONVERT_TZ(COALESCE(p.pago_em, p.criado_em), '+00:00', '-03:00')";
const NO_PERIODO = "COALESCE(p.pago_em, p.criado_em) >= CONVERT_TZ(?, '-03:00', '+00:00') AND COALESCE(p.pago_em, p.criado_em) < CONVERT_TZ(DATE_ADD(?, INTERVAL 1 DAY), '-03:00', '+00:00')";
const CRIADO_NO_PERIODO = NO_PERIODO.replaceAll('COALESCE(p.pago_em, p.criado_em)', 'p.criado_em');

const AGRUPAR = {
  dia: `DATE_FORMAT(${LOCAL}, '%Y-%m-%d')`,
  semana: `DATE_FORMAT(DATE_SUB(${LOCAL}, INTERVAL WEEKDAY(${LOCAL}) DAY), '%Y-%m-%d')`,
  mes: `DATE_FORMAT(${LOCAL}, '%Y-%m-01')`
};

export const resumo = async ({ de, ate }) => {
  const r = await um(`SELECT COUNT(*) AS pedidos, COALESCE(SUM(p.total), 0) AS faturamento, COALESCE(ROUND(AVG(p.total)), 0) AS ticket,
      COALESCE(SUM((SELECT SUM(${VENDIDAS}) FROM pedido_itens i WHERE i.pedido_id = p.id)), 0) AS pecas,
      COALESCE(SUM(GREATEST(COALESCE((SELECT SUM(reembolsado) FROM pagamentos WHERE pedido_id = p.id), 0),
        COALESCE((SELECT SUM(reembolso) FROM devolucoes WHERE pedido_id = p.id), 0))), 0) AS reembolsado
    FROM pedidos p WHERE ${VENDIDO} AND ${NO_PERIODO}`, [de, ate]);
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));
};

/** Vendas por dia, semana ou mês, com zero nos intervalos sem venda. */
export async function serie({ de, ate, agrupar = 'dia' }) {
  const linhas = await q(`SELECT ${AGRUPAR[agrupar]} AS inicio, COUNT(*) AS pedidos, SUM(p.total) AS total FROM pedidos p WHERE ${VENDIDO} AND ${NO_PERIODO} GROUP BY 1`, [de, ate]);
  const mapa = new Map(linhas.map(l => [l.inicio, l]));
  const cursor = new Date(`${de}T00:00:00Z`), fim = new Date(`${ate}T00:00:00Z`), pontos = [];
  if (agrupar === 'semana') cursor.setUTCDate(cursor.getUTCDate() - (cursor.getUTCDay() + 6) % 7);
  if (agrupar === 'mes') cursor.setUTCDate(1);
  while (cursor <= fim) {
    const inicio = cursor.toISOString().slice(0, 10), l = mapa.get(inicio);
    pontos.push({ inicio, pedidos: Number(l?.pedidos || 0), total: Number(l?.total || 0) });
    if (agrupar === 'mes') cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + (agrupar === 'semana' ? 7 : 1));
  }
  return pontos;
}

export const porStatus = ({ de, ate }) => q(`SELECT p.status, COUNT(*) AS pedidos, SUM(p.total) AS total FROM pedidos p WHERE ${CRIADO_NO_PERIODO} GROUP BY p.status
  ORDER BY FIELD(p.status, 'aguardando_pagamento','pago','em_separacao','enviado','entregue','cancelado','devolvido')`, [de, ate]);
export const maisVendidos = ({ de, ate }, limite = 10) => q(`SELECT i.produto_id, MAX(i.nome) AS nome, SUM(${VENDIDAS}) AS pecas, SUM(${VENDIDAS} * i.preco_unitario) AS total
  FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id WHERE ${VENDIDO} AND ${NO_PERIODO} GROUP BY i.produto_id HAVING pecas > 0 ORDER BY pecas DESC, total DESC LIMIT ?`, [de, ate, String(limite)]);
export const cuponsUsados = ({ de, ate }) => q(`SELECT p.cupom_codigo AS codigo, COUNT(*) AS pedidos, SUM(p.desconto_cupom) AS desconto, SUM(p.total) AS total
  FROM pedidos p WHERE p.cupom_codigo IS NOT NULL AND ${VENDIDO} AND ${NO_PERIODO} GROUP BY 1 ORDER BY pedidos DESC`, [de, ate]);
export const porFuncionario = ({ de, ate }) => q(`SELECT f.nome, COUNT(*) AS pedidos, SUM(p.total) AS total FROM pedidos p JOIN funcionarios f ON f.id = p.funcionario_id
  WHERE ${VENDIDO} AND ${NO_PERIODO} GROUP BY f.id ORDER BY total DESC`, [de, ate]);
export const porOrigem = ({ de, ate }) => q(`SELECT p.origem, COUNT(*) AS pedidos, SUM(p.total) AS total FROM pedidos p WHERE ${VENDIDO} AND ${NO_PERIODO} GROUP BY 1 ORDER BY total DESC`, [de, ate]);
export const margem = ({ de, ate }) => um(`SELECT COALESCE(SUM(i.quantidade * i.preco_unitario), 0) AS receita, COALESCE(SUM(i.quantidade * i.custo_unitario), 0) AS custo,
    COALESCE(SUM(i.custo_unitario IS NULL), 0) AS itens_sem_custo
  FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id WHERE ${VENDIDO} AND ${NO_PERIODO}`, [de, ate]);
export const vendas = ({ de, ate }) => q(`SELECT p.codigo, p.criado_em, p.pago_em, p.status, p.origem, p.nome, p.subtotal, p.desconto_cupom, p.desconto_pix, p.desconto_manual, p.frete, p.total,
    p.forma_pagamento, p.cupom_codigo, f.nome AS funcionario FROM pedidos p LEFT JOIN funcionarios f ON f.id = p.funcionario_id
  WHERE ${CRIADO_NO_PERIODO} ORDER BY p.id`, [de, ate]);

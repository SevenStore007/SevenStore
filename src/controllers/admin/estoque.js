import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Estoque from '../../models/Estoque.js';
import { auditar } from '../../services/auditoria.js';
import { id, inteiro, linhaUnica, texto, validar, z } from '../../utils/validacao.js';
import { ErroNegocio } from '../../utils/erros.js';

export async function lista(req, res) {
  const f = { busca: linhaUnica(req.query.busca).slice(0, 80), soBaixo: req.query.baixo === '1', pagina: Math.max(parseInt(req.query.pagina, 10) || 1, 1) };
  res.render('admin/estoque/lista', { titulo: 'Estoque', ...await Estoque.listar(f), ...f, query: req.query });
}

export async function movimentar(req, res) {
  const d = validar(z.object({ variacao_id: id, tipo: z.enum(['entrada', 'saida', 'ajuste']), quantidade: inteiro(0, 99999), motivo: texto(200, 2) }), req.body);
  if (d.tipo !== 'ajuste' && d.quantidade === 0) throw new ErroNegocio('Informe a quantidade.');
  const comum = { variacaoId: d.variacao_id, motivo: d.motivo, funcionarioId: req.eu.id };
  const saldo = d.tipo === 'ajuste' ? await Estoque.ajustarPara({ ...comum, saldo: d.quantidade })
    : await Estoque.movimentar({ ...comum, tipo: d.tipo, quantidade: d.tipo === 'entrada' ? d.quantidade : -d.quantidade });
  await auditar(req, `registrou ${{ entrada: 'entrada', saida: 'saída', ajuste: 'ajuste' }[d.tipo]}`, 'estoque', d.variacao_id, null, { quantidade: d.quantidade, saldo, motivo: d.motivo });
  avisarNaProxima(req, `Estoque atualizado. Saldo: ${saldo}.`);
  const p = new URLSearchParams({ ...(req.body.busca && { busca: linhaUnica(req.body.busca) }), ...(req.body.baixo === '1' && { baixo: '1' }), pagina: Number(req.body.pagina) || 1 });
  res.redirect(`/admin/estoque?${p}`);
}

export async function historico(req, res) {
  const f = { tipo: String(req.query.tipo || ''), variacao: Number(req.query.variacao) || null, pagina: Math.max(parseInt(req.query.pagina, 10) || 1, 1) };
  res.render('admin/estoque/historico', { titulo: 'Histórico do estoque', ...await Estoque.historico(f), ...f, tipos: Estoque.TIPOS, query: req.query });
}

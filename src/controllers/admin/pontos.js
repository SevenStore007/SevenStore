import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Configuracao from '../../models/Configuracao.js';
import * as Pontos from '../../models/Pontos.js';
import { auditar } from '../../services/auditoria.js';
import * as pontos from '../../services/pontos.js';
import { ErroNegocio } from '../../utils/erros.js';
import { reais } from '../../utils/formatos.js';
import { dinheiro, id, inteiro, texto, validar, z } from '../../utils/validacao.js';

async function mostrar(res, { dados = {}, erros = {}, mensagem = null, pagina = 1 } = {}) {
  const [cfg, resumo, trocas, premios] = await Promise.all([Configuracao.carregar(), Pontos.resumo(), Pontos.resgates({ pagina }), Pontos.recompensas()]);
  res.render('admin/pontos', { titulo: 'Programa de pontos', cfg, resumo, ...trocas, premios: premios.length, pagina, query: {}, erros, mensagem, dados: { pontos_cada: reais(cfg.pontos_cada), pontos_ganha: cfg.pontos_ganha, ...dados } });
}
export const ver = (req, res) => mostrar(res, { pagina: Math.max(parseInt(req.query.pagina, 10) || 1, 1) });

export async function salvarRegra(req, res) {
  try {
    const d = validar(z.object({ pontos_cada: dinheiro(100), pontos_ganha: inteiro(1, 10000) }), req.body);
    const { pontos_cada, pontos_ganha } = await Configuracao.carregar();
    await Configuracao.salvar(d);
    await auditar(req, 'mudou a regra', 'pontos', null, { pontos_cada, pontos_ganha }, d);
    avisarNaProxima(req, 'Regra salva. Ela vale para os próximos pedidos.');
    res.redirect('/admin/pontos');
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    return mostrar(res.status(erro.status), { dados: req.body, erros: erro.campos, mensagem: erro.message });
  }
}

const CHAVES = { programa: ['pontos_ativo', 'o programa de pontos'], trocas: ['pontos_trocas', 'as trocas de pontos'] };
/** Liga e desliga o programa inteiro ou só as trocas. Os pontos dos clientes ficam guardados. */
export async function alternar(req, res) {
  const { parte, ligar } = validar(z.object({ parte: z.enum(['programa', 'trocas']), ligar: z.enum(['0', '1']) }), req.body);
  const [chave, nome] = CHAVES[parte], valor = ligar === '1';
  await Configuracao.salvar({ [chave]: valor });
  await auditar(req, `${valor ? 'ligou' : 'desligou'} ${nome}`, 'pontos', null);
  avisarNaProxima(req, `${parte === 'programa' ? 'Programa de pontos' : 'Troca de pontos'}: ${valor ? 'ligado' : 'desligado'}.`.replace('Troca de pontos: ligado', 'Troca de pontos: ligada').replace('Troca de pontos: desligado', 'Troca de pontos: desligada'));
  res.redirect('/admin/pontos');
}

export async function resolver(req, res) {
  const d = validar(z.object({ id, acao: z.enum(['entregar', 'cancelar']) }), { ...req.body, id: req.params.id });
  const r = await pontos.resolver(d.id, d.acao, req.eu);
  await auditar(req, d.acao === 'entregar' ? 'entregou o brinde' : 'cancelou a troca', 'pontos', d.id, null, { premio: r.nome, pontos: r.pontos });
  avisarNaProxima(req, d.acao === 'entregar' ? 'Brinde marcado como entregue.' : `Troca cancelada. ${r.pontos} pontos voltaram para o cliente.`);
  res.redirect('/admin/pontos#trocas');
}

export async function ajustar(req, res) {
  const d = validar(z.object({ id, pontos: inteiro(-1000000, 1000000), motivo: texto(200, 3) }), { ...req.body, id: req.params.id });
  if (!d.pontos) throw new ErroNegocio('Informe quantos pontos somar ou tirar.');
  const saldo = await pontos.ajustar({ clienteId: d.id, pontos: d.pontos, motivo: d.motivo, funcionario: req.eu });
  await auditar(req, 'ajustou os pontos', 'cliente', d.id, null, { pontos: d.pontos, motivo: d.motivo, saldo });
  avisarNaProxima(req, `Pontos ajustados. Saldo: ${saldo}.`);
  res.redirect(`/admin/clientes/${d.id}#pontos`);
}

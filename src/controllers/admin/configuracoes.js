import { env } from '../../config/env.js';
import { avisarNaProxima } from '../../middlewares/locais.js';
import * as Configuracao from '../../models/Configuracao.js';
import { auditar } from '../../services/auditoria.js';
import * as integracoes from '../../services/integracoes.js';
import { MODELOS } from '../../services/textosLegais.js';
import { ErroNegocio } from '../../utils/erros.js';
import { DIAS, digitos, reais, UFS } from '../../utils/formatos.js';
import { dinheiroOpcional, email, httpsOpcional, inteiro, inteiroOpcional, linhaUnica, marcado, textoLongoOpcional, textoOpcional, validar, z } from '../../utils/validacao.js';

/** Confere os dois dígitos verificadores. Aceita vazio e letras, previstas no CNPJ alfanumérico (desde julho de 2026). */
export function cnpjValido(valor) {
  const c = valor.toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1{13}$/.test(c)) return false;
  const digito = base => {
    let peso = 2, soma = 0;
    for (const letra of [...base].reverse()) { soma += (letra.charCodeAt(0) - 48) * peso; peso = peso === 9 ? 2 : peso + 1; }
    return soma % 11 < 2 ? 0 : 11 - soma % 11;
  };
  const d1 = digito(c.slice(0, 12));
  return c.slice(12) === `${d1}${digito(c.slice(0, 12) + d1)}`;
}
const vazio = e => e.transform(v => v ?? '');

const SECOES = {
  loja: z.object({
    whatsapp: z.preprocess(v => digitos(v).replace(/^55(?=\d{10,11}$)/, ''), z.string().regex(/^([1-9]\d{9,10})?$/, 'Informe o número com DDD.')),
    email: z.preprocess(v => linhaUnica(v).toLowerCase(), z.union([z.literal(''), z.email()], 'Informe um e-mail válido.')),
    aviso_topo: vazio(textoOpcional(80)), endereco: vazio(textoOpcional(250)), ...Object.fromEntries(DIAS.map(([dia]) => [`horario_${dia}`, vazio(textoOpcional(60))])), razao_social: vazio(textoOpcional(150)),
    cnpj: z.preprocess(linhaUnica, z.string().max(20).refine(v => !v || cnpjValido(v), 'Esse CNPJ não é válido. Confira os números.')),
    instagram: httpsOpcional, tiktok: httpsOpcional, mapa_url: httpsOpcional, feito_por_url: httpsOpcional
  }),
  pagamento: z.object({ pix_percentual: inteiro(0, 50), parcelas: inteiro(1, 12), minutos_reserva: inteiro(30, 1440), boleto_ativo: marcado, boleto_dias: inteiro(3, 15) }),
  frete: z.object({
    cep_origem: z.preprocess(digitos, z.string().regex(/^(\d{8})?$/, 'O CEP tem 8 números.')), frete_gratis_acima: dinheiroOpcional.transform(v => v || 0), melhor_envio_ativo: marcado,
    remetente_rua: vazio(textoOpcional(160)), remetente_numero: vazio(textoOpcional(20)), remetente_complemento: vazio(textoOpcional(80)), remetente_bairro: vazio(textoOpcional(100)),
    remetente_cidade: vazio(textoOpcional(100)), remetente_uf: z.preprocess(linhaUnica, z.enum(['', ...UFS], 'Escolha o estado.')), inscricao_estadual: vazio(textoOpcional(20))
  }),
  politicas: z.object({ prazo_troca_dias: inteiroOpcional(1, 365), politica_termos: vazio(textoLongoOpcional(30000)), politica_privacidade: vazio(textoLongoOpcional(30000)), politica_frete: vazio(textoLongoOpcional(30000)), politica_trocas: vazio(textoLongoOpcional(30000)) })
};

async function mostrar(res, { secao = 'loja', dados = {}, erros = {}, mensagem = null, teste = null } = {}) {
  const cfg = await Configuracao.carregar();
  res.render('admin/configuracoes', {
    titulo: 'Configurações', secao, erros, mensagem, teste, dados: { ...cfg, ...Object.fromEntries(Object.entries(MODELOS).map(([k, v]) => [k, cfg[k] || v])), frete_gratis_acima: cfg.frete_gratis_acima ? reais(cfg.frete_gratis_acima) : '', ...dados },
    integracoes: { mercadoPago: Boolean(env.mercadoPago.token), melhorEnvio: Boolean(env.melhorEnvio.token), email: Boolean(env.smtp.host) }
  });
}
export const ver = (req, res) => mostrar(res, { secao: req.query.secao === 'integracoes' || Object.hasOwn(SECOES, req.query.secao || '') ? req.query.secao : 'loja' });

const TESTES = {
  email: req => integracoes.testarEmail(validar(z.object({ para: email }), req.body).para),
  dominio: () => integracoes.conferirDominio(),
  mercadopago: () => integracoes.testarMercadoPago(),
  melhorenvio: async () => integracoes.testarMelhorEnvio(await Configuracao.carregar())
};
export async function testar(req, res) {
  const { servico } = req.params;
  if (!Object.hasOwn(TESTES, servico)) throw new ErroNegocio('Teste inexistente.', { status: 404 });
  try {
    await mostrar(res, { secao: 'integracoes', dados: { para: req.body.para }, teste: { servico, linhas: await TESTES[servico](req) } });
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    await mostrar(res.status(erro.status), { secao: 'integracoes', dados: req.body, erros: erro.campos, mensagem: erro.message });
  }
}

export async function salvar(req, res) {
  const { secao } = req.params;
  if (!Object.hasOwn(SECOES, secao)) throw new ErroNegocio('Seção inexistente.', { status: 404 });
  try {
    const d = validar(SECOES[secao], req.body);
    // Texto igual ao modelo não é gravado: assim ele continua acompanhando as melhorias do modelo.
    for (const chave of Object.keys(MODELOS)) if (d[chave] === MODELOS[chave]) d[chave] = '';
    const antes = await Configuracao.carregar();
    await Configuracao.salvar(d);
    await auditar(req, 'editou', 'configurações', secao, antes, d);
    avisarNaProxima(req, 'Configurações salvas. O site já mostra a mudança.');
    res.redirect(`/admin/configuracoes?secao=${secao}`);
  } catch (erro) {
    if (!(erro instanceof ErroNegocio)) throw erro;
    return mostrar(res.status(erro.status), { secao, dados: req.body, erros: erro.campos, mensagem: erro.message });
  }
}

import { q } from '../config/db.js';
import { DIAS } from '../utils/formatos.js';

/** Valores usados enquanto a loja não preenche o painel. Vazio aparece como "a preencher". */
export const PADRAO = {
  nome: 'Seven Store',
  aviso_topo: '',
  whatsapp: '', email: '', endereco: '', cnpj: '', razao_social: '', inscricao_estadual: '',
  ...Object.fromEntries(DIAS.map(([dia]) => [`horario_${dia}`, 'Aberto 24 horas'])),
  instagram: '', tiktok: '', mapa_url: '', feito_por_url: 'https://nex7step.vercel.app',
  pix_percentual: 3,
  parcelas: 6,
  minutos_reserva: 30,
  boleto_ativo: false, boleto_dias: 3,
  cep_origem: '', remetente_rua: '', remetente_numero: '', remetente_complemento: '', remetente_bairro: '', remetente_cidade: '', remetente_uf: '',
  frete_gratis_acima: 0,
  melhor_envio_ativo: false,
  pontos_ativo: false, pontos_trocas: true, pontos_cada: 1000, pontos_ganha: 1,
  prazo_troca_dias: null,
  politica_termos: '', politica_privacidade: '', politica_frete: '', politica_trocas: ''
};

const VALIDADE = 15_000;
let guardado = null, ate = 0;

export async function carregar() {
  if (guardado && Date.now() < ate) return guardado;
  const linhas = await q('SELECT chave, valor FROM configuracoes');
  guardado = Object.freeze({ ...PADRAO, ...Object.fromEntries(linhas.map(l => [l.chave, l.valor])) });
  ate = Date.now() + VALIDADE;
  return guardado;
}

export async function salvar(dados) {
  for (const [chave, valor] of Object.entries(dados)) {
    if (!Object.hasOwn(PADRAO, chave)) continue;
    await q('INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)', [chave, JSON.stringify(valor)]);
  }
  esquecer();
}

export const esquecer = () => { guardado = null; };

const OBRIGATORIOS = {
  whatsapp: 'WhatsApp', email: 'E-mail', endereco: 'Endereço', cnpj: 'CNPJ',
  instagram: 'Instagram', tiktok: 'TikTok', cep_origem: 'CEP de origem do frete'
};
export const pendencias = cfg => Object.entries(OBRIGATORIOS).filter(([chave]) => !cfg[chave]).map(([, nome]) => nome);

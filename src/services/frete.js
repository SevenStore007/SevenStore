import * as Frete from '../models/Frete.js';
import { env } from '../config/env.js';
import { log } from '../utils/log.js';
import { pacote, subtotalDe } from './precos.js';

// Faixas de CEP dos Correios por estado (5 primeiros dígitos). Dispensa consulta externa para saber a UF.
const FAIXAS = [
  ['SP', 1000, 19999], ['RJ', 20000, 28999], ['ES', 29000, 29999], ['MG', 30000, 39999], ['BA', 40000, 48999], ['SE', 49000, 49999],
  ['PE', 50000, 56999], ['AL', 57000, 57999], ['PB', 58000, 58999], ['RN', 59000, 59999], ['CE', 60000, 63999], ['PI', 64000, 64999],
  ['MA', 65000, 65999], ['PA', 66000, 68899], ['AP', 68900, 68999], ['AM', 69000, 69299], ['RR', 69300, 69399], ['AM', 69400, 69899],
  ['AC', 69900, 69999], ['DF', 70000, 72799], ['GO', 72800, 72999], ['DF', 73000, 73699], ['GO', 73700, 76799], ['RO', 76800, 76999],
  ['TO', 77000, 77999], ['MT', 78000, 78899], ['MS', 79000, 79999], ['PR', 80000, 87999], ['SC', 88000, 89999], ['RS', 90000, 99999]
];
export const ufDoCep = cep => {
  const n = Number(cep.slice(0, 5));
  return FAIXAS.find(([, de, ate]) => n >= de && n <= ate)?.[0] || null;
};

const prazo = (min, max) => max === min ? `${max} ${max === 1 ? 'dia útil' : 'dias úteis'}` : `${min} a ${max} dias úteis`;

/** Opções a partir das regras do painel. Função pura, para poder ser testada sem banco. */
export function aplicarRegras(regras, { cep, uf, pesoG, valorProdutos }) {
  return regras.filter(r =>
    (!r.ufs || r.ufs.split(',').includes(uf)) &&
    (!r.cep_inicio || cep >= r.cep_inicio) && (!r.cep_fim || cep <= r.cep_fim) &&
    (r.peso_max_g === null || pesoG <= r.peso_max_g)
  ).map(r => {
    const extra = Math.max(Math.ceil((pesoG - 1000) / 1000), 0) * r.valor_kg_extra;
    const gratis = r.gratis_acima !== null && valorProdutos >= r.gratis_acima;
    return { id: `regra-${r.id}`, nome: r.nome, propria: Boolean(r.entrega_propria), valor: gratis ? 0 : r.valor + extra, prazo: prazo(r.prazo_min, r.prazo_max) };
  });
}

async function melhorEnvio({ cep, origem, p, valorProdutos }) {
  const resposta = await fetch(`${env.melhorEnvio.url}/api/v2/me/shipment/calculate`, {
    method: 'POST',
    signal: AbortSignal.timeout(6000),
    headers: {
      Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${env.melhorEnvio.token}`,
      'User-Agent': `Seven Store (${env.melhorEnvio.contato})`
    },
    body: JSON.stringify({
      from: { postal_code: origem }, to: { postal_code: cep },
      package: { weight: Math.max(p.peso_g / 1000, 0.1), height: Math.max(p.altura_cm, 2), width: Math.max(p.largura_cm, 11), length: Math.max(p.comprimento_cm, 16) },
      options: { insurance_value: valorProdutos / 100, receipt: false, own_hand: false }
    })
  });
  if (!resposta.ok) throw new Error(`Melhor Envio respondeu ${resposta.status}`);
  const servicos = await resposta.json();
  return servicos.filter(s => !s.error && Number(s.custom_price ?? s.price) > 0).map(s => {
    const d = s.custom_delivery_range || s.delivery_range || {};
    return { id: `me-${s.id}`, nome: `${s.company?.name || ''} ${s.name}`.trim(), valor: Math.round(Number(s.custom_price ?? s.price) * 100), prazo: d.max ? prazo(d.min, d.max) : 'prazo informado no envio' };
  });
}

/** Meios de envio para um CEP. Usa o Melhor Envio quando ligado; se ele falhar, valem as regras do painel. */
export async function cotar({ cep, itens, cfg, desconto = 0 }) {
  const uf = ufDoCep(cep);
  if (!uf || !itens.length) return { uf, opcoes: [] };
  const p = pacote(itens), valorProdutos = subtotalDe(itens) - desconto;
  let opcoes = [];
  if (cfg.melhor_envio_ativo && env.melhorEnvio.token && cfg.cep_origem) {
    try {
      opcoes = await melhorEnvio({ cep, origem: cfg.cep_origem, p, valorProdutos });
    } catch (erro) {
      log.warn({ erro: erro.message }, 'Cotação do Melhor Envio falhou; usando as regras do painel');
    }
  }
  // Com o Melhor Envio respondendo, das regras do painel só ficam as entregas feitas pela própria loja.
  const regras = (await Frete.ativas()).filter(r => !opcoes.length || r.entrega_propria);
  opcoes.push(...aplicarRegras(regras, { cep, uf, pesoG: p.peso_g, valorProdutos }));
  opcoes.sort((a, b) => a.valor - b.valor);
  // O frete grátis da loja vale para a opção mais barata.
  if (opcoes.length && cfg.frete_gratis_acima > 0 && valorProdutos >= cfg.frete_gratis_acima) opcoes[0] = { ...opcoes[0], valor: 0 };
  return { uf, opcoes };
}

const guardados = new Map();
/** Nos testes, as respostas vêm daqui: nenhuma consulta sai para a internet. */
export const cepsDeTeste = {};

/** Endereço pelo ViaCEP, para preencher e conferir o formulário. Falha vira null: a pessoa digita. */
export async function enderecoDoCep(cep) {
  if (env.teste) return cepsDeTeste[cep] || null;
  if (guardados.has(cep)) return guardados.get(cep);
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(4000) });
    const d = r.ok ? await r.json() : null;
    if (!d || d.erro) return null;
    const endereco = { rua: d.logradouro || '', bairro: d.bairro || '', cidade: d.localidade || '', uf: d.uf || '' };
    if (guardados.size >= 1000) guardados.clear();
    guardados.set(cep, endereco);
    return endereco;
  } catch {
    return null;
  }
}
/** O que o CEP informa vale mais do que o que veio do formulário, mesmo que alguém destrave os campos no navegador. */
export async function comEnderecoDoCep(dados) {
  const oficial = await enderecoDoCep(dados.cep) || {};
  return { ...dados, ...Object.fromEntries(Object.entries(oficial).filter(([, v]) => v)) };
}

// Leva o pedido pago para o carrinho do Melhor Envio e traz de volta o código de rastreio.
import { env } from '../config/env.js';
import * as Pedido from '../models/Pedido.js';
import { ErroNegocio, naoEncontrado } from '../utils/erros.js';
import { log } from '../utils/log.js';
import * as melhorEnvio from './melhorEnvio.js';
import { pacote } from './precos.js';

const PRONTOS = ['pago', 'em_separacao'];
/** Marca o pedido enquanto a etiqueta é criada. */
const CRIANDO = 'criando';
/** O pedido usa um serviço do Melhor Envio e está na hora de despachar. */
export const podeLevar = p => Boolean(melhorEnvio.ligado() && p.frete_servico_id && !p.melhor_envio_id && PRONTOS.includes(p.status));

const REMETENTE = {
  razao_social: 'razão social', cnpj: 'CNPJ', whatsapp: 'WhatsApp', email: 'e-mail', cep_origem: 'CEP de origem',
  remetente_rua: 'rua', remetente_numero: 'número', remetente_bairro: 'bairro', remetente_cidade: 'cidade', remetente_uf: 'estado'
};
/** O que ainda falta preencher em Configurações para a loja poder despachar. */
export const faltaNoRemetente = cfg => Object.entries(REMETENTE).filter(([chave]) => !cfg[chave]).map(([, nome]) => nome);

async function comErroClaro(acao) {
  try { return await acao(); } catch (erro) {
    if (erro instanceof ErroNegocio) throw erro;
    log.error({ erro: erro.message }, 'Falha no Melhor Envio');
    throw new ErroNegocio(erro instanceof melhorEnvio.ErroMelhorEnvio ? erro.message : 'O Melhor Envio não respondeu. Confira o carrinho no site deles antes de tentar de novo.', { status: 502 });
  }
}

/** O CPF do destinatário é exigido pela transportadora. Ele só passa por aqui: não fica gravado na loja. */
export async function levarAoCarrinho(pedidoId, { cpf, chaveNota }, cfg) {
  const p = await Pedido.porId(pedidoId);
  if (!p) throw naoEncontrado('Pedido não encontrado.');
  if (!podeLevar(p)) throw new ErroNegocio('Este pedido não pode ir para o carrinho do Melhor Envio agora.', { status: 409 });
  const falta = faltaNoRemetente(cfg);
  if (falta.length) throw new ErroNegocio(`Preencha em Configurações: ${falta.join(', ')}.`);
  const itens = await Pedido.medidas(p.id);
  // Reserva antes de chamar: dois cliques juntos criam uma etiqueta só.
  if (!await Pedido.trocarEtiqueta(p.id, null, CRIANDO)) throw new ErroNegocio('A etiqueta deste pedido já está sendo criada.', { status: 409 });
  try {
    const id = await comErroClaro(() => melhorEnvio.adicionarAoCarrinho({
      servico: p.frete_servico_id, itens, pacote: pacote(itens), chaveNota, codigo: p.codigo, link: `${env.url}/admin/pedidos/${p.id}`,
      remetente: {
        name: cfg.razao_social, phone: cfg.whatsapp, email: cfg.email, company_document: cfg.cnpj.replace(/[^0-9A-Z]/gi, ''), state_register: cfg.inscricao_estadual || undefined,
        address: cfg.remetente_rua, number: cfg.remetente_numero, complement: cfg.remetente_complemento || undefined, district: cfg.remetente_bairro,
        city: cfg.remetente_cidade, state_abbr: cfg.remetente_uf, country_id: 'BR', postal_code: cfg.cep_origem
      },
      destinatario: {
        name: p.nome, phone: p.telefone, email: p.email, document: cpf, address: p.rua, number: p.numero, complement: p.complemento || undefined,
        district: p.bairro, city: p.cidade, state_abbr: p.uf, country_id: 'BR', postal_code: p.cep
      }
    }));
    await Pedido.trocarEtiqueta(p.id, CRIANDO, id);
    return id;
  } catch (erro) {
    await Pedido.trocarEtiqueta(p.id, CRIANDO, null);
    throw erro;
  }
}

const SITUACOES = { pending: 'no carrinho, falta pagar', released: 'paga, falta imprimir e postar', posted: 'postada', delivered: 'entregue', undelivered: 'não entregue' };

/** Busca a situação da etiqueta. Cancelada ou apagada lá, ela é solta aqui para poder ser refeita. */
export async function atualizar(p) {
  if (!p.melhor_envio_id) throw new ErroNegocio('Este pedido ainda não tem etiqueta.');
  const r = p.melhor_envio_id === CRIANDO ? null : await comErroClaro(() => melhorEnvio.rastrear(p.melhor_envio_id));
  if (!r || ['canceled', 'cancelled', 'expired'].includes(r.situacao)) {
    await Pedido.trocarEtiqueta(p.id, p.melhor_envio_id, null);
    return { texto: 'A etiqueta foi cancelada ou saiu do carrinho. Você já pode criar outra.' };
  }
  const novo = r.rastreio && r.rastreio !== p.rastreio ? r.rastreio.slice(0, 80) : null;
  if (novo) await Pedido.atualizar(p.id, { rastreio: novo });
  return { rastreio: novo, texto: `Etiqueta ${SITUACOES[r.situacao] || `em “${r.situacao}”`}.${r.rastreio ? ` Rastreio: ${r.rastreio}.` : ' O rastreio aparece depois que a etiqueta é gerada.'}` };
}

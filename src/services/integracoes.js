// Testes que a equipe roda no painel para saber se cada serviço de fora está funcionando.
import { Resolver } from 'node:dns/promises';
import { env } from '../config/env.js';
import { brl } from '../utils/formatos.js';
import * as email from './email.js';
import * as melhorEnvio from './melhorEnvio.js';
import * as mercadoPago from './mercadoPago.js';

const linha = (ok, texto) => ({ ok, texto });
const sim = texto => linha(true, texto), nao = texto => linha(false, texto);

const SMTP = {
  EAUTH: 'O serviço de e-mail recusou o usuário ou a senha. Confira SMTP_USER e SMTP_PASSWORD.',
  EDNS: 'O endereço do serviço não existe. Confira SMTP_HOST.', ENOTFOUND: 'O endereço do serviço não existe. Confira SMTP_HOST.',
  ETIMEDOUT: 'O serviço de e-mail não respondeu. Confira SMTP_HOST e use a porta 587.', ECONNECTION: 'Não consegui conectar. Confira SMTP_HOST e use a porta 587.',
  ESOCKET: 'A conexão segura falhou. Confira SMTP_HOST e use a porta 587.', ECONNREFUSED: 'O serviço recusou a conexão. Confira SMTP_HOST e SMTP_PORT.',
  EENVELOPE: 'O serviço recusou o remetente ou o destinatário. O domínio de MAIL_FROM precisa estar verificado nele.'
};

export async function testarEmail(para) {
  if (!email.configurado && env.producao) return [nao('Faltam as variáveis SMTP_HOST, SMTP_USER, SMTP_PASSWORD e MAIL_FROM na hospedagem.')];
  try {
    await email.teste(para);
  } catch (erro) {
    email.registrarFalha(erro);
    return [nao(SMTP[erro.code] || 'O serviço de e-mail não aceitou a mensagem.'), ...(erro.response ? [nao(`Resposta do serviço: ${String(erro.response).slice(0, 200)}`)] : [])];
  }
  return [sim(email.configurado ? `Enviado para ${para}. Confira a caixa de entrada e o spam.` : 'Ambiente de teste: o e-mail foi gravado em storage/emails.')];
}

export const dominioDoRemetente = (remetente = env.remetente) => remetente.match(/@([a-z0-9.-]+\.[a-z]{2,})/i)?.[1].toLowerCase() || '';
const PUBLICOS = /^(gmail|hotmail|outlook|yahoo|icloud|live|bol|uol|terra)\./;
// Nomes de chave usados pelos serviços mais comuns: Resend, Brevo, Google, Zoho, SendGrid, Microsoft, Mailchimp e Amazon.
const CHAVES = ['resend', 'brevo1', 'brevo2', 'mail', 'google', 'zmail', 'zoho', 's1', 's2', 'selector1', 'selector2', 'k1', 'k2', 'default'];

/** Lê os registros públicos do domínio que provam que os e-mails são mesmo da loja. */
export async function conferirDominio(dominio = dominioDoRemetente(), dns = new Resolver({ timeout: 3000, tries: 1 })) {
  if (!dominio || dominio === 'exemplo.com.br') return [nao('Defina MAIL_FROM na hospedagem com um e-mail do domínio da loja.')];
  if (PUBLICOS.test(dominio)) return [nao(`MAIL_FROM usa ${dominio}. Use um e-mail do domínio da loja: de um endereço gratuito, as mensagens caem no spam.`)];
  const ler = async nome => { try { return (await dns.resolveTxt(nome)).map(t => t.join('')); } catch (erro) { if (['ENOTFOUND', 'ENODATA'].includes(erro.code)) return []; throw erro; } };
  try {
    const [raiz, envio, dmarc, chaves, mx] = await Promise.all([
      ler(dominio), ler(`send.${dominio}`), ler(`_dmarc.${dominio}`), Promise.all(CHAVES.map(c => ler(`${c}._domainkey.${dominio}`).catch(() => []))),
      dns.resolveMx(dominio).catch(() => [])
    ]);
    const spf = raiz.filter(t => /^v=spf1\b/i.test(t)), politica = dmarc.filter(t => /^v=DMARC1\b/i.test(t));
    const dkim = CHAVES.filter((_, i) => chaves[i].some(t => /\bp=[A-Za-z0-9+/]/.test(t)));
    return [
      spf.length > 1 ? nao('SPF: há mais de um registro, e isso anula todos. Junte em um só.')
        : spf.length || envio.some(t => /^v=spf1\b/i.test(t)) ? sim('SPF: encontrado.') : nao('SPF: não encontrado.'),
      dkim.length ? sim(`DKIM: encontrado (${dkim.join(', ')}).`) : nao('DKIM: não encontrado nos nomes mais usados. Confira no painel do serviço de e-mail se o domínio aparece como verificado.'),
      politica.length > 1 ? nao('DMARC: há mais de um registro. Deixe só um.') : politica.length ? sim(`DMARC: encontrado (${politica[0].match(/\bp=\w+/)?.[0] || 'sem política'}).`) : nao('DMARC: não encontrado.'),
      mx.length ? sim('Recebimento: o domínio tem caixa de entrada.') : nao('Recebimento: o domínio não recebe e-mails. Quem responder à loja vai ter a mensagem devolvida.')
    ].map(l => ({ ...l, texto: l.texto.replace(':', ` (${dominio}):`) }));
  } catch {
    return [nao('Não consegui consultar o domínio agora. Tente de novo em instantes.')];
  }
}

export async function testarMercadoPago() {
  if (!env.mercadoPago.token) return [nao('Faltam as variáveis MERCADOPAGO_ACCESS_TOKEN e MERCADOPAGO_WEBHOOK_SECRET na hospedagem.')];
  try {
    const ativos = await mercadoPago.meiosAtivos();
    return [
      sim(`O Mercado Pago aceitou a chave${env.mercadoPago.token.startsWith('TEST-') ? ', que é de teste: nenhum pagamento é real' : ''}.`),
      ...[['bank_transfer', 'Pix'], ['credit_card', 'Cartão de crédito'], ['debit_card', 'Cartão de débito'], ['ticket', 'Boleto']]
        .map(([tipo, nome]) => linha(ativos.has(tipo), `${nome}: ${ativos.has(tipo) ? 'disponível na conta' : 'não aparece na conta'}.`)),
      env.mercadoPago.segredoWebhook ? sim(`Aviso de pagamento: cadastre ${env.url}/webhooks/mercadopago no Mercado Pago.`) : nao('Falta MERCADOPAGO_WEBHOOK_SECRET: sem ele o pedido não muda para “Pago”.')
    ];
  } catch (erro) {
    return [nao(/respondeu 40[13]/.test(erro.message) ? 'O Mercado Pago recusou a chave. Copie de novo o Access Token.' : 'O Mercado Pago não respondeu. Tente de novo em instantes.')];
  }
}

export async function testarMelhorEnvio(cfg) {
  if (!melhorEnvio.ligado()) return [nao('Falta a variável MELHORENVIO_TOKEN na hospedagem.')];
  if (!cfg.cep_origem) return [nao('Preencha o CEP de onde os pedidos saem, na aba Frete.')];
  try {
    const servicos = await melhorEnvio.calcular({ origem: cfg.cep_origem, destino: '01310100', pacote: { peso_g: 500, altura_cm: 5, largura_cm: 20, comprimento_cm: 30 }, valorProdutos: 10000 });
    return [
      servicos.length ? sim(`Funcionando. Uma camiseta para São Paulo: ${servicos.map(s => `${s.nome} ${brl(s.valor)}`).join(', ')}.`) : nao('O token funciona, mas nenhum serviço atende esse trajeto. Confira o CEP de origem.'),
      linha(cfg.melhor_envio_ativo, cfg.melhor_envio_ativo ? 'A cotação está ligada no carrinho.' : 'A cotação está desligada. Ligue na aba Frete.')
    ];
  } catch (erro) {
    return [nao(erro instanceof melhorEnvio.ErroMelhorEnvio ? erro.message : 'O Melhor Envio não respondeu. Tente de novo em instantes.')];
  }
}

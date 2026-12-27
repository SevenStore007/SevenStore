import { existsSync } from 'node:fs';
import path from 'node:path';

if (process.env.NODE_ENV !== 'test' && existsSync('.env')) process.loadEnvFile('.env');

const e = process.env;
const teste = e.NODE_ENV === 'test';
const vercel = Boolean(e.VERCEL);
// A Vercel nem sempre informa NODE_ENV. Site publicado é sempre produção: sem pagamento simulado e com cookies seguros.
const producao = e.NODE_ENV === 'production' || (vercel && !teste && e.VERCEL_ENV !== 'development');
const semBarra = url => url.replace(/\/+$/, '');
// Na Vercel, sem APP_URL, vale o endereço que ela mesma informa: o de produção ou o da prévia.
const daVercel = [e.VERCEL_ENV === 'production' && e.VERCEL_PROJECT_PRODUCTION_URL, e.VERCEL_BRANCH_URL, e.VERCEL_URL].filter(Boolean).map(h => `https://${h}`);
const url = semBarra((e.APP_URL || daVercel[0] || 'http://localhost:3000').trim());
if (!URL.canParse(url) || (producao && !url.startsWith('https://'))) throw new Error('APP_URL precisa ser o endereço completo da loja, como https://www.seudominio.com.br.');
/** Com e sem "www" são a mesma loja: a hospedagem pode levar de um para o outro. */
function comESemWww(endereco) {
  const { protocol, host } = new URL(endereco);
  return [host, host.startsWith('www.') ? host.slice(4) : `www.${host}`].map(h => `${protocol}//${h}`);
}
const enderecos = comESemWww(url);

function segredo(nome) {
  const valor = e[nome] || '';
  if (valor.length >= 32) return valor;
  if (producao || !teste) {
    throw new Error(`Defina ${nome} com pelo menos 32 caracteres, no .env ou nas variáveis da hospedagem. O .env.example mostra como gerar.`);
  }
  return `somente-para-testes-${nome}`.padEnd(48, 'x');
}

export const env = {
  producao,
  teste,
  /** Site rodando em funções: sem disco permanente, sem processo sempre ligado e com várias cópias ao mesmo tempo. */
  vercel,
  porta: Number(e.PORT) || 3000,
  url,
  enderecos,
  /** De onde um formulário pode vir: a loja e, na Vercel, os endereços que ela cria para cada publicação. */
  origens: [...new Set([...enderecos, ...daVercel])],
  trustProxy: vercel ? 1 : Number(e.TRUST_PROXY) || 0,
  chaveApp: segredo('APP_KEY'),
  segredoSessao: segredo('SESSION_SECRET'),
  segredoTarefas: e.CRON_SECRET || '',
  storage: path.resolve(e.STORAGE_DIR || './storage'),
  db: {
    host: e.DB_HOST || '127.0.0.1',
    port: Number(e.DB_PORT) || 3306,
    user: e.DB_USER || 'seven',
    password: e.DB_PASSWORD || '',
    database: e.DB_NAME || 'seven_store',
    ssl: e.DB_SSL === 'true' || /\.tidbcloud\.com$/.test(e.DB_HOST || '') ? { minVersion: 'TLSv1.2' } : undefined,
    // Só aceita receber a chave do servidor sem TLS quando o banco está na mesma máquina ou em rede interna.
    allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', undefined, ''].includes(e.DB_HOST) || e.DB_REDE_PRIVADA === 'true'
  },
  smtp: { host: e.SMTP_HOST || '', port: Number(e.SMTP_PORT) || 587, user: e.SMTP_USER || '', pass: e.SMTP_PASSWORD || '' },
  remetente: e.MAIL_FROM || 'Seven Store <nao-responda@exemplo.com.br>',
  mercadoPago: { token: e.MERCADOPAGO_ACCESS_TOKEN || '', segredoWebhook: e.MERCADOPAGO_WEBHOOK_SECRET || '' },
  melhorEnvio: {
    token: e.MELHORENVIO_TOKEN || '',
    url: semBarra(e.MELHORENVIO_URL || 'https://melhorenvio.com.br'),
    contato: e.MELHORENVIO_CONTATO || ''
  }
};

if (producao && env.mercadoPago.token && !env.mercadoPago.segredoWebhook) {
  throw new Error('Defina MERCADOPAGO_WEBHOOK_SECRET: sem ele não há como confirmar que um aviso de pagamento é verdadeiro.');
}

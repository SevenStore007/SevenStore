// Verificação em duas etapas (RFC 6238): SHA-1, 6 dígitos, 30 segundos, o padrão dos aplicativos autenticadores.
import { createHmac, randomBytes } from 'node:crypto';
import { iguais } from './cripto.js';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASSO = 30;

export function gerarSegredo() {
  return Array.from(randomBytes(32), b => ALFABETO[b & 31]).join('');
}

function base32(texto) {
  let bits = '';
  for (const letra of texto) bits += ALFABETO.indexOf(letra).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
}

export function codigoDoPasso(segredo, passo) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(passo));
  const h = createHmac('sha1', base32(segredo)).update(contador).digest();
  const i = h[19] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, '0');
}

export const passoAtual = (agora = Date.now()) => Math.floor(agora / 1000 / PASSO);

/** Devolve o passo aceito, ou null. Tolera 30 s de relógio atrasado ou adiantado e recusa códigos já usados. */
export function verificarTotp(segredo, codigo, ultimoPasso = null, agora = Date.now()) {
  if (!/^\d{6}$/.test(codigo)) return null;
  for (const desvio of [0, -1, 1]) {
    const passo = passoAtual(agora) + desvio;
    if ((ultimoPasso === null || passo > Number(ultimoPasso)) && iguais(codigoDoPasso(segredo, passo), codigo)) return passo;
  }
  return null;
}

export const enderecoOtp = (segredo, email) =>
  `otpauth://totp/${encodeURIComponent(`Seven Store:${email}`)}?secret=${segredo}&issuer=${encodeURIComponent('Seven Store')}`;

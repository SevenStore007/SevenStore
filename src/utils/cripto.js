import argon2 from 'argon2';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

// Argon2id com os parâmetros mínimos recomendados pela OWASP (19 MiB, 2 iterações).
const ARGON = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
const chave = finalidade => createHmac('sha256', env.chaveApp).update(finalidade).digest();

export const hashSenha = senha => argon2.hash(senha, ARGON);

// Quando o e-mail não existe, comparamos com um hash qualquer para a resposta levar o mesmo tempo.
let hashFicticio;
export async function conferirSenha(hash, senha) {
  hashFicticio ??= hashSenha(randomBytes(16).toString('hex'));
  const confere = await argon2.verify(hash || await hashFicticio, senha).catch(() => false);
  return Boolean(hash) && confere;
}

export const tokenAleatorio = () => randomBytes(32).toString('base64url');
export const sha256 = texto => createHash('sha256').update(texto).digest('hex');
export const assinar = (finalidade, texto) => createHmac('sha256', chave(finalidade)).update(texto).digest('base64url');

export function iguais(a, b) {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function cifrar(texto) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave('cifra'), iv);
  const corpo = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]).toString('base64');
}

export function decifrar(valor) {
  const b = Buffer.from(valor, 'base64');
  const d = createDecipheriv('aes-256-gcm', chave('cifra'), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

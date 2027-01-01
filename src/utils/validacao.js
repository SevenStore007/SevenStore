import { z } from 'zod';
import { deCampoData, digitos, UFS } from './formatos.js';
import { ErroNegocio } from './erros.js';

z.config(z.locales.pt());

// Caracteres de controle, de largura zero, de inversão de direção e "tags" Unicode são invisíveis na tela.
// Servem para esconder instruções em um texto (inclusive para assistentes de IA que venham a lê-lo) ou para imitar
// outro texto. Nenhum tem uso legítimo nos formulários da loja.
const INVISIVEIS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\u{E0000}-\u{E007F}]/gu;
export const limparTexto = t => t.normalize('NFC').replace(INVISIVEIS, '').replace(/\r\n?/g, '\n').trim();

const primeiro = v => Array.isArray(v) ? v[0] : v;
const comoTexto = v => { const x = primeiro(v); return x === undefined || x === null ? '' : typeof x === 'object' ? '' : String(x); };

export const linhaUnica = v => limparTexto(comoTexto(v)).replace(/\s+/g, ' ');

/** Peças reutilizadas pelos esquemas. Tudo o que chega de formulário é texto. */
export const texto = (max, min = 1) => z.preprocess(linhaUnica, z.string().min(min, min > 1 ? undefined : 'Preencha este campo.').max(max));
export const textoOpcional = max => z.preprocess(linhaUnica, z.string().max(max)).transform(v => v || null);
export const textoLongo = (max, min = 1) => z.preprocess(v => limparTexto(comoTexto(v)), z.string().min(min, min > 1 ? undefined : 'Preencha este campo.').max(max));
export const textoLongoOpcional = max => z.preprocess(v => limparTexto(comoTexto(v)), z.string().max(max)).transform(v => v || null);

export const email = z.preprocess(v => linhaUnica(v).toLowerCase(), z.email('Informe um e-mail válido.').max(190));
export const senhaNova = z.preprocess(comoTexto, z.string().min(10, 'Use pelo menos 10 caracteres.').max(128)
  .refine(s => new Set(s).size >= 5, 'Essa senha é fácil de adivinhar. Misture mais caracteres.'));
export const senhaInformada = z.preprocess(comoTexto, z.string().min(1, 'Informe a senha.').max(128));
export const telefone = z.preprocess(v => digitos(comoTexto(v)).replace(/^55(?=\d{10,11}$)/, ''), z.string().regex(/^[1-9]\d{9,10}$/, 'Informe o número com DDD.'));
export const telefoneOpcional = z.preprocess(v => digitos(comoTexto(v)).replace(/^55(?=\d{10,11}$)/, ''),
  z.string().regex(/^([1-9]\d{9,10})?$/, 'Informe o número com DDD.')).transform(v => v || null);
export const cep = z.preprocess(v => digitos(comoTexto(v)), z.string().regex(/^\d{8}$/, 'O CEP tem 8 números.'));
export const cepOpcional = z.preprocess(v => digitos(comoTexto(v)), z.string().regex(/^(\d{8})?$/, 'O CEP tem 8 números.')).transform(v => v || null);
export const uf = z.preprocess(v => linhaUnica(v).toUpperCase(), z.enum(UFS, 'Escolha o estado.'));

export const inteiro = (min, max) => z.preprocess(v => { const t = comoTexto(v).trim(); return /^-?\d{1,9}$/.test(t) ? Number(t) : NaN; },
  z.number('Informe um número inteiro.').int().min(min).max(max));
export const inteiroOpcional = (min, max) => z.preprocess(v => comoTexto(v).trim() || null, z.union([z.null(), inteiro(min, max)], 'Informe um número inteiro.'));
export const id = inteiro(1, 4294967295);
export const idOpcional = z.preprocess(v => comoTexto(v).trim() || null, z.union([z.null(), id], 'Opção inválida.'));
export const marcado = z.preprocess(v => ['1', 'on', 'true'].includes(comoTexto(v)), z.boolean());

/** "1.299,90", "1299,9" ou "1299.90" para centavos. */
export function centavos(valor) {
  let t = comoTexto(valor).replace(/[R$\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return /^\d{1,7}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN;
}
export const dinheiro = (min = 0) => z.preprocess(centavos, z.number('Informe um valor, como 129,90.').min(min, min ? 'O valor precisa ser maior que zero.' : undefined).max(99999999));
export const dinheiroOpcional = z.preprocess(v => comoTexto(v).trim() ? centavos(v) : null, z.number('Informe um valor, como 129,90.').min(0).max(99999999).nullable());
export const dataHoraOpcional = z.preprocess(v => { const t = comoTexto(v); return t ? (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) ? deCampoData(t) : new Date(NaN)) : null; },
  z.date('Informe uma data válida.').nullable());
export const dataOpcional = z.preprocess(v => comoTexto(v) || null, z.iso.date('Informe uma data válida.').nullable());

/** Só caminhos do próprio site ou https. Barra "javascript:", "//outro-site" e afins. */
export const linkSeguro = z.preprocess(linhaUnica, z.string().max(300)
  .refine(v => /^\/(?![/\\])[^\s\\]*$/.test(v) || /^https:\/\/[^\s"'<>\\]+$/.test(v), 'Use um caminho do site, como /lancamentos, ou um endereço https://.'));
export const httpsOpcional = z.preprocess(linhaUnica, z.string().max(300).refine(v => !v || /^https:\/\/[^\s"'<>\\]+$/.test(v), 'Use um endereço que comece com https://.'));

export const caminhoInterno = (valor, padrao = '/') => typeof valor === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(valor) ? valor : padrao;

/** Valida e devolve os dados limpos, ou lança ErroNegocio com as mensagens por campo. */
export function validar(esquema, dados) {
  const r = esquema.safeParse(dados ?? {});
  if (r.success) return r.data;
  const campos = {};
  for (const p of r.error.issues) campos[p.path.join('.') || 'geral'] ??= p.message;
  throw new ErroNegocio(campos.geral || 'Confira os campos destacados.', { campos });
}
export { z };

function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(.)\1{10}$/.test(c)) return false;
  const digito = n => { const r = [...c.slice(0, n)].reduce((s, x, i) => s + Number(x) * (n + 1 - i), 0) * 10 % 11; return r === 10 ? 0 : r; };
  return digito(9) === Number(c[9]) && digito(10) === Number(c[10]);
}
export const cpf = z.preprocess(v => digitos(comoTexto(v)), z.string().refine(cpfValido, 'Esse CPF não é válido. Confira os números.'));
export const chaveNotaOpcional = z.preprocess(v => digitos(comoTexto(v)), z.string().regex(/^(\d{44})?$/, 'A chave da nota fiscal tem 44 números.'));

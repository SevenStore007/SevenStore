import { randomBytes } from 'node:crypto';
import { mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { q, um } from '../config/db.js';
import { env } from '../config/env.js';
import { ErroNegocio } from '../utils/erros.js';

export const PASTA = path.join(env.storage, 'midia');
/** Em funções não existe disco permanente: as imagens ficam no banco, e a rede da Vercel guarda uma cópia perto do visitante. */
export const noBanco = env.vercel;
export const LARGURAS = { produto: [480, 1000, 1600], banner: [960, 1920], bannerCelular: [480, 900] };
export const TAMANHO_MAXIMO = 8 * 1024 * 1024;

// Confere os primeiros bytes do arquivo. A extensão e o tipo informados pelo navegador não valem como prova.
function formato(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/**
 * Regrava a imagem em WebP nos tamanhos usados pelo site. Como o arquivo original é descartado, qualquer código
 * escondido nele e os metadados (local da foto, aparelho) não chegam ao site.
 */
export async function salvar(buffer, tipo) {
  const recusado = new ErroNegocio('Envie uma imagem JPG, PNG ou WebP válida.', { campos: { imagem: 'Arquivo inválido.' } });
  if (!formato(buffer)) throw recusado;
  const nome = randomBytes(12).toString('hex');
  if (!noBanco) await mkdir(PASTA, { recursive: true });
  const gravar = async (arquivo, imagem) => noBanco
    ? q('INSERT INTO midias (nome, dados) VALUES (?, ?)', [arquivo, await imagem.toBuffer()]) : imagem.toFile(path.join(PASTA, arquivo));
  try {
    const base = sharp(buffer, { limitInputPixels: 50_000_000, failOn: 'error' }).rotate();
    await Promise.all(LARGURAS[tipo].map(w => gravar(`${nome}-${w}.webp`, base.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 82 }))));
  } catch (erro) {
    await remover(nome);
    // Falha do banco não é culpa da imagem.
    if (erro.sqlMessage || erro.code) throw erro;
    throw recusado;
  }
  return nome;
}

export async function remover(nome) {
  if (!/^[a-f0-9]{24}$/.test(nome || '')) return;
  if (noBanco) return void await q('DELETE FROM midias WHERE nome LIKE ?', [`${nome}-%`]);
  const arquivos = await readdir(PASTA).catch(() => []);
  await Promise.all(arquivos.filter(a => a.startsWith(`${nome}-`)).map(a => rm(path.join(PASTA, a), { force: true })));
}

/** Entrega a imagem guardada no banco. O nome nunca se repete, então a cópia pode durar para sempre. */
export async function doBanco(req, res, next) {
  const nome = req.path.slice(1);
  if (!/^[a-f0-9]{24}-\d{3,4}\.webp$/.test(nome)) return next();
  const m = await um('SELECT dados FROM midias WHERE nome = ?', [nome]);
  if (!m) return next();
  res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' }).send(m.dados);
}

export const url = (nome, largura) => `/midia/${nome}-${largura}.webp`;
export const srcset = (nome, tipo) => LARGURAS[tipo].map(w => `${url(nome, w)} ${w}w`).join(', ');

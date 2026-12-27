// Troca as imagens de celular dos banners de exemplo antigos (altas demais) pelas novas, que são mais baixas.
// Compara a imagem com a original, então um banner enviado pela loja nunca é alterado.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { q } from '../src/config/db.js';
import * as imagens from '../src/services/imagens.js';

// Miniatura de 8 x 10 pixels em tons de cinza de cada imagem antiga.
const ANTIGAS = {
  lancamentos: 'CgoKDEl6rw4KCgolvXFzFwoKCninuJ2sCgoKOH5pl10MDAxAqJtRDhgXDR8QWxgNN1pTYywODg4vVUldQg8PDyI2MSIaEBAQERERERERERE=',
  promocoes: '6ubl6O/v7+/j19jb7+/v7+/v7+/v7+/v7+3dzb6tno4/NCUxLUI9LStFS0E6RCYXaXiHlqa0xNPb29vb29vb29TU1NTU1NTUzc3Nzc3Nzc0=',
  tenis: 'IkIdJB0kHx07iU9oYmJBRjOWQWmAh3FQHR8dHx4fHh0dHUjPfiEdHR972d7eyZ1DU+Hk5OTk47RK7O/2472UXSp3UCgZGhwdHR0dHR0dHR0='
};
const miniatura = arquivo => sharp(arquivo).resize(8, 10, { fit: 'fill' }).greyscale().raw().toBuffer();
const igual = (a, b) => a.length === b.length && a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length < 4;

export async function atualizarBannersDeExemplo() {
  let trocados = 0;
  for (const banner of await q('SELECT id, imagem_celular FROM banners WHERE imagem_celular IS NOT NULL')) {
    const atual = await readFile(path.join(imagens.PASTA, `${banner.imagem_celular}-480.webp`)).then(miniatura).catch(() => null);
    const nome = atual && Object.keys(ANTIGAS).find(n => igual(atual, Buffer.from(ANTIGAS[n], 'base64')));
    if (!nome) continue;
    const nova = await imagens.salvar(await readFile(path.join(import.meta.dirname, `../database/exemplos/banner-${nome}-celular.jpg`)), 'bannerCelular');
    await q('UPDATE banners SET imagem_celular = ? WHERE id = ?', [nova, banner.id]);
    await imagens.remover(banner.imagem_celular);
    trocados++;
  }
  return trocados;
}

// Gera public/icones.svg (sprite) a partir do Font Awesome Free. Rode só quando precisar de um ícone novo.
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'node_modules/@fortawesome/fontawesome-free/svgs';
const ICONES = {
  solid: `bag-shopping cart-plus chevron-down chevron-left chevron-right clock credit-card envelope location-dot paper-plane
    truck-fast magnifying-glass user bars xmark trash plus minus star check circle-check circle-info triangle-exclamation
    rotate-left ruler lock filter house box tags warehouse receipt users image ticket percent gear message bullhorn
    user-tie shield-halved clock-rotate-left right-from-bracket eye eye-slash copy pen download arrow-up arrow-down chart-column
    arrow-up-right-from-square store key palette magnifying-glass-plus barcode address-book id-badge headset ban bell gift coins`.split(/\s+/),
  brands: ['whatsapp', 'instagram', 'tiktok', 'pix', 'cc-visa', 'cc-mastercard']
};

const simbolos = Object.entries(ICONES).flatMap(([estilo, nomes]) => nomes.map(nome => {
  const svg = readFileSync(`${BASE}/${estilo}/${nome}.svg`, 'utf8');
  const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
  const caminhos = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"[^>]*>/g)].map(m => `<path d="${m[1]}"/>`).join('');
  return `<symbol id="${nome}" viewBox="${viewBox}">${caminhos}</symbol>`;
}));

writeFileSync('public/icones.svg',
  `<!-- Font Awesome Free (https://fontawesome.com/license/free), ícones CC BY 4.0 -->\n<svg xmlns="http://www.w3.org/2000/svg">${simbolos.join('')}</svg>\n`);
console.log(`${simbolos.length} ícones gravados em public/icones.svg`);

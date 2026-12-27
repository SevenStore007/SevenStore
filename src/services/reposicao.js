import { env } from '../config/env.js';
import * as AvisoEstoque from '../models/AvisoEstoque.js';
import * as email from './email.js';

const peca = a => [a.produto, a.tamanho && `tamanho ${a.tamanho}`, a.cor].filter(Boolean).join(', ');
const link = a => `${env.url}/produto/${a.slug}`;

/** Roda a cada minuto: avisa quem esperava uma peça que voltou, não importa por qual caminho o estoque mudou. */
export async function avisarReposicao() {
  let n = 0;
  for (const a of await AvisoEstoque.prontos()) {
    // Sem e-mail configurado no servidor, o aviso espera em vez de se perder.
    if (a.email && env.producao && !email.configurado) continue;
    if (!await AvisoEstoque.marcarChegada(a.id)) continue;
    n++;
    try {
      await email.produtoVoltou(a.email, { nome: a.nome, peca: peca(a), link: link(a) });
    } catch (erro) {
      email.registrarFalha(erro);
      await AvisoEstoque.desfazerChegada(a.id);
    }
  }
  return n;
}

export const linkWhatsapp = a => `https://wa.me/55${a.whatsapp}?text=${encodeURIComponent(
  `Olá, ${a.nome.split(' ')[0]}! Aqui é da Seven Store. Você pediu para saber quando chegasse: ${peca(a)}. Já está disponível:\n${link(a)}`)}`;

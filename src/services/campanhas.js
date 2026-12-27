import { env } from '../config/env.js';
import * as Campanha from '../models/Campanha.js';
import * as email from './email.js';

export const POR_VEZ = 20;
const absoluto = link => link?.startsWith('/') ? env.url + link : link;
const cancelar = token => `${env.url}/novidades/cancelar?token=${token}`;
const paraPessoa = (texto, nome) => texto.replaceAll('{nome}', nome.trim().split(/\s+/)[0]);

/** Partes da mensagem já com o nome da pessoa. */
const montar = m => ({
  assunto: paraPessoa(m.assunto, m.nome), texto: paraPessoa(m.mensagem, m.nome), cupom: m.cupom_codigo, link: absoluto(m.link), cancelar: cancelar(m.token)
});

export const enviarEmail = m => email.novidade(m.email, montar(m));

/** Conversa pronta no WhatsApp da loja. Quem aperta "enviar" é a equipe: o site não manda sozinho. */
export function linkWhatsapp(m) {
  const { assunto, texto, cupom, link, cancelar: sair } = montar(m);
  const linhas = [`*${assunto}*`, texto, cupom && `Cupom: *${cupom}*`, link, `Para não receber mais: ${sair}`].filter(Boolean);
  return `https://wa.me/55${m.whatsapp}?text=${encodeURIComponent(linhas.join('\n\n'))}`;
}

let enviando = false;
/** Manda os próximos e-mails da fila, em lotes pequenos para o serviço de e-mail não bloquear a loja. */
export async function enviarFila() {
  if (enviando) return 0;
  enviando = true;
  let n = 0;
  try {
    for (const m of await Campanha.filaDeEmails(POR_VEZ)) {
      // Marca antes de mandar: se o servidor cair no meio, ninguém recebe a mesma mensagem duas vezes.
      if (!await Campanha.marcarEnvio(m.envio_id, 'pendente', 'enviado')) continue;
      try {
        await enviarEmail(m);
        n++;
      } catch (erro) {
        email.registrarFalha(erro);
        await Campanha.marcarEnvio(m.envio_id, 'enviado', 'falhou');
      }
    }
  } finally { enviando = false; }
  return n;
}

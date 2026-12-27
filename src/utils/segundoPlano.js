import { waitUntil } from '@vercel/functions';

/**
 * Trabalho que continua depois da resposta, como mandar um e-mail. Em funções, sem este aviso a máquina pode ser
 * congelada assim que a página é entregue. Fora da Vercel, não muda nada.
 */
export function segundoPlano(promessa) {
  waitUntil(promessa);
  return promessa;
}

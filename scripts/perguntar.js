// Perguntas no terminal. Com esconder, o que a pessoa digita não aparece na tela.
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const linhas = rl[Symbol.asyncIterator]();
let oculto = false;
const escrever = rl._writeToOutput?.bind(rl);
if (escrever) rl._writeToOutput = t => { if (!oculto) escrever(t); };

export async function perguntar(texto, { esconder = false } = {}) {
  process.stdout.write(texto);
  oculto = esconder;
  const { value } = await linhas.next();
  oculto = false;
  if (esconder) process.stdout.write('\n');
  return value ?? '';
}
export const encerrarPerguntas = () => rl.close();

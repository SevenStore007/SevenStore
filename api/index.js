// Entrada do site na Vercel. No computador e no Docker, a entrada é src/server.js.
import '../src/config/vercel.js';
import { criarApp } from '../src/app.js';

const app = criarApp();

export default function site(req, res) {
  // A Vercel coloca atalhos com os mesmos nomes dos do Express, mas com outro comportamento. Vale o do Express.
  for (const nome of ['status', 'send', 'json', 'redirect']) Reflect.deleteProperty(res, nome);
  for (const nome of ['query', 'cookies']) Reflect.deleteProperty(req, nome);
  return app(req, res);
}

import * as Cliente from '../models/Cliente.js';

export async function exigirCliente(req, res, next) {
  const cliente = req.session.clienteId && await Cliente.porId(req.session.clienteId);
  if (!cliente) {
    delete req.session.clienteId;
    const voltar = req.method === 'GET' ? `?voltar=${encodeURIComponent(req.originalUrl)}` : '';
    return res.redirect(`/conta/entrar${voltar}`);
  }
  // Páginas com dados pessoais não ficam guardadas no navegador.
  res.set('Cache-Control', 'no-store');
  req.cliente = res.locals.cliente = cliente;
  next();
}

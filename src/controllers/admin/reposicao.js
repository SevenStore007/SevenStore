import * as AvisoEstoque from '../../models/AvisoEstoque.js';
import { linkWhatsapp } from '../../services/reposicao.js';
import { id, validar, z } from '../../utils/validacao.js';

export async function lista(req, res) {
  const [esperando, conversas] = await Promise.all([AvisoEstoque.esperando(), AvisoEstoque.conversas()]);
  res.render('admin/reposicao', { titulo: 'Avisos de reposição', esperando, conversas: conversas.map(a => ({ ...a, url: linkWhatsapp(a) })) });
}
export async function marcarConversa(req, res) {
  await AvisoEstoque.marcarConversa(validar(z.object({ id }), { id: req.params.id }).id);
  res.redirect(303, '/admin/reposicao');
}

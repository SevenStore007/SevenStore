import { assinaturaValida } from '../services/mercadoPago.js';
import { processarAviso } from '../services/pagamentos.js';
import { log } from '../utils/log.js';

export async function mercadoPago(req, res) {
  const dataId = req.query['data.id'];
  if (typeof dataId !== 'string' || !assinaturaValida({ assinatura: req.get('x-signature'), requestId: req.get('x-request-id'), dataId })) {
    return res.status(401).json({ erro: 'Assinatura inválida' });
  }
  if ((req.query.type || req.body?.type) !== 'payment') return res.sendStatus(200);
  try {
    await processarAviso(dataId);
    res.sendStatus(200);
  } catch (erro) {
    // Com 500, o Mercado Pago tenta de novo mais tarde.
    log.error({ erro: erro.message }, 'Falha ao processar aviso de pagamento');
    res.sendStatus(500);
  }
}

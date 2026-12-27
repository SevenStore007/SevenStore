import { Router, json } from 'express';
import { mercadoPago } from '../controllers/webhooks.js';
import * as limites from '../middlewares/limites.js';

const rotas = Router();
rotas.post('/mercadopago', limites.webhook, json({ limit: '50kb' }), mercadoPago);
export default rotas;

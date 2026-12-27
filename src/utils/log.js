import pino from 'pino';
import { env } from '../config/env.js';

// Os registros nunca incluem corpo de requisição, cookies, tokens ou dados pessoais: só método, rota, status e erro.
export const log = pino({
  level: env.teste ? process.env.LOG_TESTE || 'silent' : env.producao ? 'info' : 'debug',
  redact: { paths: ['req.headers', '*.senha', '*.password', '*.token', '*.authorization', '*.email', '*.telefone'], censor: '[removido]' }
});

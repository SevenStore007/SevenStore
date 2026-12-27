import { criarApp } from './app.js';
import { pool } from './config/db.js';
import { env } from './config/env.js';
import { provedor } from './services/pagamentos.js';
import { configurado as emailConfigurado } from './services/email.js';
import { iniciarTarefas } from './services/tarefas.js';
import { log } from './utils/log.js';

const servidor = criarApp().listen(env.porta, () => {
  log.info(`Seven Store em ${env.url} (porta ${env.porta})`);
  if (!provedor()) log.warn('Mercado Pago não configurado: o checkout on-line está desligado.');
  if (env.producao && !emailConfigurado) log.warn('SMTP não configurado: nenhum e-mail será enviado.');
});
iniciarTarefas();

for (const sinal of ['SIGTERM', 'SIGINT']) {
  process.on(sinal, () => {
    servidor.close(async () => { await pool.end(); process.exit(0); });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}

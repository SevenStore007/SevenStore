import express from 'express';
import path from 'node:path';
import { cabecalhos } from './middlewares/seguranca.js';
import { rotaInexistente, tratarErros } from './middlewares/erros.js';
import { ajudantes, locaisLoja } from './middlewares/locais.js';
import * as limites from './middlewares/limites.js';
import { env } from './config/env.js';
import { q } from './config/db.js';
import { doBanco, noBanco, PASTA } from './services/imagens.js';
import { rodarTarefas, tarefasPorVisita } from './services/tarefas.js';
import { iguais } from './utils/cripto.js';
import rotasAdmin from './routes/admin.js';
import rotasLoja from './routes/loja.js';
import rotasWebhooks from './routes/webhooks.js';

const RAIZ = path.resolve(import.meta.dirname, '..');

export function criarApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.set('query parser', 'simple');
  app.set('view engine', 'ejs');
  app.set('views', path.join(RAIZ, 'src/views'));
  if (env.producao) app.enable('view cache');
  Object.assign(app.locals, ajudantes, { urlBase: env.url });

  app.use(cabecalhos);
  if (env.vercel) {
    app.use(tarefasPorVisita);
    // O agendador da Vercel se identifica com o CRON_SECRET.
    app.get('/tarefas', async (req, res) => {
      if (!env.segredoTarefas || !iguais(req.get('authorization'), `Bearer ${env.segredoTarefas}`)) return res.sendStatus(401);
      await rodarTarefas();
      res.json({ ok: true });
    });
    // Um endereço só: quem entra pelo endereço .vercel.app vai para o domínio da loja, sem perder o carrinho no caminho.
    // Entre "com www" e "sem www" quem decide é a Vercel: mexer aqui também criaria um vai e volta sem fim.
    const daLoja = new Set(env.enderecos.map(u => new URL(u).hostname));
    if (env.producao && process.env.VERCEL_ENV === 'production') app.use((req, res, next) => {
      if (req.method !== 'GET' || daLoja.has(req.hostname) || /^\/(saude|webhooks)/.test(req.path)) return next();
      res.redirect(308, env.url + req.originalUrl);
    });
  }
  const guardar = { index: false, dotfiles: 'ignore', immutable: true, maxAge: env.producao ? '1y' : 0 };
  app.use(express.static(path.join(RAIZ, 'public'), guardar));
  app.use('/midia', noBanco ? doBanco : express.static(PASTA, guardar), rotaInexistente);
  app.get('/saude', limites.geral, async (req, res) => {
    await q('SELECT 1');
    res.json({ ok: true });
  });

  app.use('/webhooks', rotasWebhooks);
  app.use(limites.geral);
  app.use('/admin', rotasAdmin);
  app.use(rotasLoja);

  app.use(rotaInexistente);
  // Garante que a página de erro tenha menu e rodapé mesmo quando a falha acontece antes dos middlewares da loja.
  app.use((erro, req, res, next) => {
    if (res.locals.cfg) return next(erro);
    // A sessão provisória sai antes da resposta: o express-session quebraria ao tentar salvá-la.
    const provisoria = !req.session;
    if (provisoria) req.session = {};
    const seguir = () => { if (provisoria) delete req.session; next(erro); };
    locaisLoja(req, res, () => {}).then(seguir, seguir);
  });
  app.use(tratarErros);
  return app;
}

// Roda na Vercel a cada publicação: atualiza a estrutura do banco antes de o site novo entrar no ar.
// Se algo estiver errado, a publicação para aqui e a versão anterior continua no ar.
// Nas prévias (outras branches) o banco não é tocado.
const OBRIGATORIAS = ['APP_KEY', 'SESSION_SECRET', 'CRON_SECRET', 'DB_HOST', 'DB_USER', 'DB_PASSWORD', 'NODEJS_HELPERS'];

async function publicar() {
  const faltam = OBRIGATORIAS.filter(nome => !process.env[nome]);
  if (faltam.length) throw new Error(`Faltam variáveis na Vercel: ${faltam.join(', ')}. Rode "npm run preparar:producao" no computador e importe o arquivo .env.vercel em Settings, Environment Variables.`);
  const { migrar } = await import('./migrar.js');
  await migrar();
}

if (['preview', 'development'].includes(process.env.VERCEL_ENV)) console.log('Prévia: a estrutura do banco não foi alterada.');
else await publicar().catch(erro => {
  console.error(`\nA publicação parou.\n${erro.message || erro.code}`);
  process.exitCode = 1;
});

// Deixa a loja pronta para rodar neste computador: cria o banco, o .env, as tabelas e os produtos de exemplo.
// Pode rodar de novo: o que já existe é mantido.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { encerrarPerguntas, perguntar } from './perguntar.js';

process.chdir(path.join(import.meta.dirname, '..'));

async function criarBanco() {
  const host = '127.0.0.1', port = Number(process.env.DB_PORT) || 3306;
  console.log('Vou criar o banco no MySQL deste computador. A senha do root é usada só agora e não fica guardada.');
  const password = await perguntar('Senha do root do MySQL: ', { esconder: true });
  const con = await mysql.createConnection({ host, port, user: 'root', password, allowPublicKeyRetrieval: true });
  try {
    const [[{ versao }]] = await con.query('SELECT VERSION() AS versao');
    if (/mariadb/i.test(versao) || parseInt(versao, 10) < 8) throw new Error(`A loja precisa do MySQL 8. O que está ligado aqui é ${versao}. O XAMPP usa MariaDB, que não serve.`);
    const senha = randomBytes(24).toString('hex');
    for (const banco of ['seven_store', 'seven_store_test']) await con.query(`CREATE DATABASE IF NOT EXISTS ${banco} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
    for (const origem of ['localhost', '127.0.0.1']) {
      await con.query("CREATE USER IF NOT EXISTS 'seven'@?", [origem]);
      await con.query("ALTER USER 'seven'@? IDENTIFIED BY ?", [origem, senha]);
      for (const banco of ['seven_store', 'seven_store_test']) await con.query(`GRANT ALL ON ${banco}.* TO 'seven'@?`, [origem]);
    }
    const valores = { APP_KEY: randomBytes(32).toString('base64'), SESSION_SECRET: randomBytes(32).toString('base64'), DB_PORT: port, DB_PASSWORD: senha };
    const modelo = await readFile('.env.example', 'utf8');
    await writeFile('.env', modelo.replace(/^(\w+)=.*$/gm, (linha, nome) => nome in valores ? `${nome}=${valores[nome]}` : linha), { mode: 0o600, flag: 'wx' });
    console.log('Banco e arquivo .env criados.');
  } finally {
    await con.end();
  }
}

const EXPLICACAO = {
  ECONNREFUSED: 'O MySQL não respondeu. Confira se ele está instalado e ligado.',
  ER_ACCESS_DENIED_ERROR: 'O MySQL recusou a senha. Rode de novo e digite a senha criada na instalação do MySQL.'
};

try {
  if (existsSync('.env')) console.log('O arquivo .env já existe e foi mantido.');
  else await criarBanco();
  const { migrar } = await import('./migrar.js');
  await migrar();
  const { pool, um } = await import('../src/config/db.js');
  if (await um('SELECT id FROM produtos LIMIT 1')) {
    console.log('Já existem produtos cadastrados: eles foram mantidos.');
    const { atualizarBannersDeExemplo } = await import('./banners-exemplo.js');
    const n = await atualizarBannersDeExemplo();
    if (n) console.log(`${n} banners de exemplo receberam a nova imagem de celular.`);
    const { completarProdutos, exemplosDePontos } = await import('./catalogo-exemplo.js');
    const novos = await completarProdutos();
    if (novos) console.log(`${novos} produtos de exemplo das áreas novas foram criados.`);
    if (await exemplosDePontos()) console.log('Programa de pontos ligado com prêmios de exemplo.');
    await pool.end();
  } else await import('./exemplos.js');
  console.log('\nTudo pronto. Agora rode: npm run admin:criar e, depois, npm run dev');
} catch (erro) {
  console.error(`\n${EXPLICACAO[erro.code] || erro.message}`);
  process.exitCode = 1;
} finally {
  encerrarPerguntas();
}

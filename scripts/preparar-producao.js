// Prepara o banco do site publicado (TiDB Cloud) a partir deste computador e escreve o arquivo com as variáveis
// que vão para a Vercel. Pode rodar de novo: o que já existe é mantido, e o que parou no meio continua.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseEnv } from 'node:util';
import mysql from 'mysql2/promise';
import { encerrarPerguntas, perguntar } from './perguntar.js';

const RAIZ = path.join(import.meta.dirname, '..'), ARQUIVO = path.join(RAIZ, '.env.vercel');
process.chdir(RAIZ);
/** Configuração da loja deste computador, de onde sai o catálogo. */
const local = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : null;
const sim = async texto => /^s/i.test((await perguntar(`${texto} (s/n): `)).trim());
const chave = () => randomBytes(32).toString('base64url');
// Aspas só quando o valor tem um sinal que mudaria a leitura do arquivo.
const linhaEnv = ([nome, valor]) => `${nome}=${/^[\w.:/@+=-]*$/.test(valor) ? valor : valor.includes("'") ? `"${valor}"` : `'${valor}'`}`;

async function perguntarDados() {
  console.log('\nNo TiDB Cloud, clique em Connect e copie os dados da conexão.\n');
  const DB_HOST = (await perguntar('HOST (termina em tidbcloud.com): ')).trim();
  const DB_PORT = (await perguntar('PORT [4000]: ')).trim() || '4000';
  const DB_USER = (await perguntar('USERNAME (termina em .root): ')).trim();
  const DB_PASSWORD = (await perguntar('PASSWORD (não aparece na tela): ', { esconder: true })).trim();
  const endereco = (await perguntar('Domínio da loja, como www.sevenstore.com.br (Enter para usar o endereço da Vercel): ')).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return {
    ...(endereco && { APP_URL: `https://${endereco}` }), APP_KEY: chave(), SESSION_SECRET: chave(), CRON_SECRET: chave(),
    DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME: 'seven_store', DB_SSL: String(process.env.SEM_TLS !== '1'),
    // Desliga os atalhos da Vercel que têm os mesmos nomes dos do Express.
    NODEJS_HELPERS: '0'
  };
}

const COMENTARIOS = `
# Quando tiver as contas, crie estas variáveis na Vercel (Settings, Environment Variables) e publique de novo.
# Enquanto elas não existirem, o recurso fica desligado.
# MERCADOPAGO_ACCESS_TOKEN
# MERCADOPAGO_WEBHOOK_SECRET
# SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD
# MAIL_FROM, por exemplo: Seven Store <contato@seudominio.com.br>
# MELHORENVIO_TOKEN e MELHORENVIO_CONTATO
`;

const PADRAO = { charset: 'utf8mb4_0900_ai_ci', timezone: 'Z' };
const conectar = (v, banco) => mysql.createConnection({ ...PADRAO, host: v.DB_HOST, port: Number(v.DB_PORT), user: v.DB_USER, password: v.DB_PASSWORD, database: banco,
  ssl: v.DB_SSL === 'true' ? { minVersion: 'TLSv1.2' } : undefined });

async function conectarLocal() {
  try {
    return await mysql.createConnection({ ...PADRAO, host: local.DB_HOST || '127.0.0.1', port: Number(local.DB_PORT) || 3306, user: local.DB_USER, password: local.DB_PASSWORD,
      database: local.DB_NAME || 'seven_store', allowPublicKeyRetrieval: true });
  } catch {
    throw new Error('Não consegui abrir o banco deste computador. Ligue o MySQL, confira se a loja abre com "npm run dev" e rode este comando de novo.');
  }
}

// Na ordem das ligações entre as tabelas. Clientes, pedidos, senhas e funcionários do computador não são copiados.
const CATALOGO = ['categorias', 'marcas', 'cores', 'tamanhos', 'produtos', 'produto_imagens', 'produto_variacoes', 'promocoes', 'cupons', 'frete_regras', 'banners', 'recompensas', 'configuracoes'];
const FILTRO = { categorias: 'ORDER BY pai_id IS NOT NULL, id', cupons: 'WHERE cliente_id IS NULL' };
/** Contagens que pertencem às vendas do computador e começam do zero na loja publicada. */
const ZERAR = { produtos: 'vendidos', cupons: 'usos' };

async function copiarCatalogo(destino) {
  const origem = await conectarLocal();
  try {
    const versao = async con => (await con.query('SELECT COUNT(*) AS n FROM migracoes'))[0][0].n;
    if (await versao(origem) < await versao(destino)) throw new Error('O banco deste computador está em uma versão antiga. Rode "npm run preparar" e depois este comando de novo.');
    await destino.beginTransaction();
    for (const tabela of [...CATALOGO].reverse()) await destino.query(`DELETE FROM ${tabela}${tabela === 'categorias' ? ' ORDER BY pai_id IS NULL' : ''}`);
    for (const tabela of CATALOGO) {
      const [linhas] = await origem.query(`SELECT * FROM ${tabela} ${FILTRO[tabela] || ''}`);
      const [colunas] = await destino.query(`SHOW COLUMNS FROM ${tabela}`);
      const nomes = colunas.filter(c => !/GENERATED/i.test(c.Extra)).map(c => c.Field);
      const valor = (linha, nome) => nome === ZERAR[tabela] ? 0 : tabela === 'configuracoes' && nome === 'valor' ? JSON.stringify(linha[nome]) : linha[nome];
      const valores = linhas.map(l => nomes.map(n => valor(l, n)));
      for (let i = 0; i < valores.length; i += 200) {
        await destino.query(`INSERT INTO ${tabela} (${nomes.map(n => `\`${n}\``).join(', ')}) VALUES ?`, [valores.slice(i, i + 200)]);
      }
      console.log(`  ${tabela}: ${linhas.length}`);
    }
    await destino.query("INSERT INTO estoque_movimentos (variacao_id, tipo, quantidade, saldo, motivo) SELECT id, 'entrada', estoque, estoque, 'Estoque trazido do computador' FROM produto_variacoes WHERE estoque > 0");
    await destino.commit();
  } catch (erro) {
    await destino.rollback().catch(() => {});
    throw erro;
  } finally { await origem.end(); }
}

/** As fotos vão do disco para o banco: só as que o catálogo usa e que ainda não chegaram lá. */
async function copiarFotos(destino) {
  const [usadas] = await destino.query('SELECT arquivo AS nome FROM produto_imagens UNION SELECT imagem FROM banners UNION SELECT imagem_celular FROM banners UNION SELECT imagem FROM recompensas');
  const [prontas] = await destino.query('SELECT nome FROM midias');
  const pasta = path.join(path.resolve(local.STORAGE_DIR || './storage'), 'midia');
  const catalogo = new Set(usadas.map(u => u.nome)), enviadas = new Set(prontas.map(p => p.nome));
  const faltam = (await readdir(pasta).catch(() => [])).filter(a => catalogo.has(a.split('-')[0]) && !enviadas.has(a));
  let lote = [], bytes = 0, feitas = 0;
  const enviar = async () => {
    await destino.query('INSERT IGNORE INTO midias (nome, dados) VALUES ?', [lote]);
    feitas += lote.length;
    process.stdout.write(`\r  fotos: ${feitas} de ${faltam.length} arquivos`);
    lote = [];
    bytes = 0;
  };
  for (const arquivo of faltam) {
    const dados = await readFile(path.join(pasta, arquivo));
    if (lote.length && bytes + dados.length > 1_000_000) await enviar();
    lote.push([arquivo, dados]);
    bytes += dados.length;
  }
  if (lote.length) await enviar();
  if (faltam.length) console.log('');
}

const PAROU_NO_MEIO = 'A criação das tabelas parou no meio em uma tentativa anterior. Se a loja ainda não está no ar, abra o SQL Editor no TiDB Cloud, rode DROP DATABASE seven_store; e depois rode este comando de novo.';
const EXPLICACAO = {
  ENOTFOUND: 'O endereço do HOST não existe. Copie de novo no TiDB Cloud.',
  ETIMEDOUT: 'O banco não respondeu. Confira a internet e se o acesso público está liberado no TiDB Cloud.',
  ECONNREFUSED: 'O banco recusou a conexão. Confira o HOST e a PORT no TiDB Cloud.',
  ER_ACCESS_DENIED_ERROR: 'Usuário ou senha recusados. No TiDB Cloud, gere uma senha nova em Connect.',
  ER_TABLE_EXISTS_ERROR: PAROU_NO_MEIO, ER_DUP_FIELDNAME: PAROU_NO_MEIO, ER_DUP_KEYNAME: PAROU_NO_MEIO
};

let v, servidor, banco, novo = false;
try {
  if (existsSync(ARQUIVO)) {
    v = parseEnv(readFileSync(ARQUIVO, 'utf8'));
    console.log(`Usando os dados de .env.vercel (${v.DB_HOST}). Para começar do zero, apague esse arquivo.`);
  } else { v = await perguntarDados(); novo = true; }

  console.log('\nConectando ao banco…');
  servidor = await conectar(v);
  const [[{ versao }]] = await servidor.query('SELECT VERSION() AS versao');
  await servidor.query(`CREATE DATABASE IF NOT EXISTS \`${v.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  console.log(`Conectado: ${versao}`);
  // Só grava depois de a conexão funcionar. O arquivo tem senhas: o .gitignore impede que ele vá para o GitHub.
  if (novo) await writeFile(ARQUIVO, `${Object.entries(v).map(linhaEnv).join('\n')}\n${COMENTARIOS}`, { mode: 0o600, flag: 'wx' });

  // A partir daqui o código do site é carregado com os dados da produção, e não com os do .env deste computador.
  Object.assign(process.env, v, { NODE_ENV: 'production', APP_URL: v.APP_URL || 'https://loja.vercel.app' });
  const { migrar } = await import('./migrar.js');
  await migrar();

  banco = await conectar(v, v.DB_NAME);
  if (local) {
    const [[{ produtos, pedidos }]] = await banco.query('SELECT (SELECT COUNT(*) FROM produtos) AS produtos, (SELECT COUNT(*) FROM pedidos) AS pedidos');
    if (!produtos && !pedidos && await sim('\nCopiar para a loja publicada os produtos, fotos, banners, frete e configurações deste computador?')) await copiarCatalogo(banco);
    await copiarFotos(banco);
  }
  const [donos] = await banco.query('SELECT f.id FROM funcionarios f JOIN perfis p ON p.id = f.perfil_id WHERE p.proprietario = 1 LIMIT 1');
  if (!donos.length) {
    console.log('\nCrie o seu acesso ao painel da loja publicada.');
    await import('./criar-admin.js');
  }
  if (!process.exitCode) console.log(`\nTudo pronto. Na Vercel, importe o arquivo:\n${ARQUIVO}\nEle tem senhas: não mande para ninguém nem coloque no GitHub.`);
} catch (erro) {
  console.error(`\n${EXPLICACAO[erro.code] || erro.message || erro.code}`);
  process.exitCode = 1;
} finally {
  encerrarPerguntas();
  // Conexão aberta deixaria o comando preso depois de um erro.
  servidor?.destroy();
  banco?.destroy();
}

// Prepara o banco de testes e oferece um "navegador" que guarda cookies e o token do formulário.
import { existsSync, readFileSync } from 'node:fs';
import { after } from 'node:test';
import { parseEnv } from 'node:util';
process.env.NODE_ENV = 'test';
// Do .env, os testes usam só o acesso ao MySQL. As chaves de pagamento e de e-mail ficam de fora.
const local = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {};
for (const nome of ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD']) if (local[nome]) process.env[nome] ||= local[nome];
process.env.DB_NAME ||= 'seven_store_test';
process.env.DB_USER ||= 'seven';
process.env.DB_PASSWORD ||= 'seven_dev';
process.env.STORAGE_DIR ||= './storage/teste';
if (!process.env.DB_NAME.endsWith('_test')) throw new Error('Os testes apagam o banco. DB_NAME precisa terminar em _test.');

const { default: supertest } = await import('supertest');
const { criarApp } = await import('../src/app.js');
const { pool, q, um } = await import('../src/config/db.js');
const { migrar } = await import('../scripts/migrar.js');
const Produto = await import('../src/models/Produto.js');
const Estoque = await import('../src/models/Estoque.js');
const Funcionario = await import('../src/models/Funcionario.js');
const Configuracao = await import('../src/models/Configuracao.js');
const { esquecerMenu } = await import('../src/models/Catalogo.js');
const { hashSenha, cifrar } = await import('../src/utils/cripto.js');
const { codigoDoPasso, gerarSegredo, passoAtual } = await import('../src/utils/totp.js');
export { Configuracao, Estoque, Funcionario, Produto, q, um };

export const SENHA = 'senha-de-teste-42';
export const app = criarApp();
after(() => pool.end());

export async function limpar() {
  const tabelas = await q("SELECT TABLE_NAME AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND TABLE_TYPE = 'BASE TABLE'");
  const con = await pool.getConnection();
  try {
    await con.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const { t } of tabelas) await con.query(`DROP TABLE \`${t}\``);
    await con.query('DROP VIEW IF EXISTS vw_catalogo, vw_precos');
    await con.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally { con.release(); }
  await migrar(() => {});
  Configuracao.esquecer();
  esquecerMenu();
}

const idDe = async (tabela, slug) => (await um(`SELECT id FROM ${tabela} WHERE slug = ? LIMIT 1`, [slug])).id;
/** Produto com uma variação M/Preto. */
export async function criarProduto({ estoque = 10, ...dados } = {}) {
  const id = await Produto.criar({ nome: 'Camiseta', descricao: 'Teste', categoria_id: await idDe('categorias', 'camisas'), preco: 10000, peso_g: 300, ativo: 1, ...dados });
  const tamanho_id = await idDe('tamanhos', 'm'), cor_id = await idDe('cores', 'preto');
  const variacaoId = await Produto.criarVariacao(id, { tamanho_id, cor_id, estoque_minimo: 2 });
  if (estoque) await Estoque.movimentar({ variacaoId, tipo: 'entrada', quantidade: estoque, motivo: 'Teste' });
  return { ...await Produto.porId(id), variacaoId, tamanho_id, cor_id };
}
export const saldo = async id => (await um('SELECT estoque FROM produto_variacoes WHERE id = ?', [id])).estoque;
export const criarFrete = (extra = {}) => {
  const d = { nome: 'Entrega', valor: 2000, prazo_min: 3, prazo_max: 5, ...extra };
  return q(`INSERT INTO frete_regras (${Object.keys(d).join(',')}) VALUES (${Object.keys(d).map(() => '?').join(',')})`, Object.values(d));
};

export class Navegador {
  constructor() { this.agente = supertest.agent(app); }

  async abrir(url) {
    this.resposta = await this.agente.get(url).set('Accept', 'text/html');
    this.token = this.resposta.text?.match(/name="_csrf" value="([^"]+)"/)?.[1] || this.token;
    return this.resposta;
  }
  /** Envia um formulário com o token da última página aberta. */
  async enviar(url, dados = {}, { origem = 'http://localhost:3000' } = {}) {
    if (!this.token) await this.abrir(url.startsWith('/admin') ? '/admin/entrar' : '/contato');
    this.resposta = await this.agente.post(url).set('Accept', 'text/html').set('Origin', origem).type('form').send({ _csrf: this.token, ...dados });
    this.token = this.resposta.text?.match(/name="_csrf" value="([^"]+)"/)?.[1] || this.token;
    return this.resposta;
  }
  campo(nome) { return this.resposta.text.match(new RegExp(`name="${nome}"[^>]*value="([^"]*)"`))?.[1]; }
}

export async function criarFuncionario(perfil, email = `${perfil.toLowerCase()}@teste.com.br`) {
  const { id: perfil_id } = await um('SELECT id FROM perfis WHERE nome = ?', [perfil]);
  const id = await Funcionario.criar({ nome: `Pessoa ${perfil}`, email, perfil_id });
  await Funcionario.definirSenha(id, await hashSenha(SENHA));
  const segredo = gerarSegredo();
  await Funcionario.guardarTotp(id, cifrar(segredo));
  await Funcionario.ativarTotp(id, 0, []);
  return { id, email, segredo };
}
export async function entrarNoPainel(f) {
  const n = new Navegador();
  await n.abrir('/admin/entrar');
  await n.enviar('/admin/entrar', { email: f.email, senha: SENHA });
  await n.abrir('/admin/verificar');
  await q('UPDATE funcionarios SET totp_ultimo_passo = 0 WHERE id = ?', [f.id]);
  await n.enviar('/admin/verificar', { codigo: codigoDoPasso(f.segredo, passoAtual()) });
  await n.abrir('/admin');
  return n;
}
export async function criarCliente(email = 'cliente@teste.com.br') {
  const n = new Navegador();
  await n.abrir('/conta/cadastro');
  await n.enviar('/conta/cadastro', { nome: 'Cliente Teste', email, telefone: '31988887777', senha: SENHA, confirmar: SENHA, aceite: '1' });
  await n.abrir('/conta');
  return Object.assign(n, { id: (await um('SELECT id FROM clientes WHERE email = ?', [email])).id });
}
export const COMPRADOR = { nome: 'Cliente Teste', email: 'cliente@teste.com.br', telefone: '31988887777', cep: '30130000', rua: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Belo Horizonte', uf: 'MG' };
/** Percorre carrinho e checkout pelo site. */
export async function comprar(n, produto, { quantidade = 1, forma = 'pix', cupom, ...extra } = {}) {
  await n.enviar('/carrinho', { produto_id: produto.id, tamanho_id: produto.tamanho_id, cor_id: produto.cor_id, quantidade });
  await n.enviar('/carrinho/frete', { cep: COMPRADOR.cep });
  if (cupom) await n.enviar('/carrinho/cupom', { codigo: cupom });
  await n.abrir('/checkout');
  await n.enviar('/checkout', { ...COMPRADOR, forma });
  const dados = { ...COMPRADOR, forma, acao: 'confirmar', chave: n.campo('chave'), total: n.campo('total'), frete: n.resposta.text.match(/value="(regra-\d+)"/)?.[1], ...extra };
  const r = await n.enviar('/checkout', dados);
  const codigo = r.headers.location?.match(/^\/pedido\/([A-Z2-9]{8})$/)?.[1];
  return { r, dados, codigo, pedido: codigo && await um('SELECT * FROM pedidos WHERE codigo = ?', [codigo]) };
}
/** Os e-mails saem em segundo plano: espera chegar à quantidade combinada antes de conferir. */
export async function esperarEmails(enviados, quantos) {
  for (let i = 0; i < 100 && enviados.length < quantos; i++) await new Promise(r => setTimeout(r, 10));
}

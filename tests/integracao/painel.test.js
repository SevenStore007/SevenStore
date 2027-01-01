import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import sharp from 'sharp';
import supertest from 'supertest';
import { app, comprar, criarCliente, criarFrete, criarFuncionario, criarProduto, entrarNoPainel, Funcionario, limpar, Navegador, q, saldo, SENHA, um } from '../apoio.js';
import rotas from '../../src/routes/admin.js';
import { codigoDoPasso, passoAtual } from '../../src/utils/totp.js';
import * as Conteudo from '../../src/models/Conteudo.js';
import { enviarFila } from '../../src/services/campanhas.js';
import { enviados } from '../../src/services/email.js';

const equipe = {}, nav = {};
let produto;
before(async () => {
  await limpar();
  for (const p of ['Proprietário', 'Gerente', 'Vendedor', 'Estoquista']) {
    equipe[p] = await criarFuncionario(p, `${p.normalize('NFD').replace(/\W/g, '').toLowerCase()}@teste.com.br`);
    nav[p] = await entrarNoPainel(equipe[p]);
    assert.equal(nav[p].resposta.status, 200, p);
  }
  produto = await criarProduto();
  await criarFrete();
});

const listaDeRotas = () => rotas.stack.filter(c => c.route).flatMap(c => Object.keys(c.route.methods).map(metodo => ({ caminho: c.route.path, metodo, permissao: c.route.stack.map(x => x.handle.permissao).find(Boolean) })));
const ABERTAS = ['/entrar', '/verificar', '/configurar-verificacao', '/esqueci', '/redefinir'];

test('toda rota do painel declara a permissão', () => {
  const rs = listaDeRotas();
  assert.ok(rs.length > 90);
  assert.deepEqual(rs.filter(r => !ABERTAS.includes(r.caminho) && !r.permissao), []);
});

test('sem entrar, nenhuma rota responde', async () => {
  for (const r of listaDeRotas().filter(r => !ABERTAS.includes(r.caminho) && r.metodo === 'get')) {
    const x = await supertest(app).get(`/admin${r.caminho.replace(/:\w+/g, '1')}`).set('Accept', 'text/html');
    assert.deepEqual([x.status, x.headers.location], [302, '/admin/entrar'], r.caminho);
  }
});

test('cada perfil só alcança o que tem permissão, em todas as rotas', async () => {
  for (const nome of ['Gerente', 'Vendedor', 'Estoquista']) {
    const f = await Funcionario.porId(equipe[nome].id);
    for (const r of listaDeRotas().filter(r => !ABERTAS.includes(r.caminho) && r.permissao !== 'qualquer')) {
      const url = `/admin${r.caminho.replace(':tipo', 'vendas').replace(':secao', 'x').replace(/:\w+/g, '999999')}`;
      const x = r.metodo === 'get' ? await nav[nome].abrir(url) : await nav[nome].enviar(url);
      const permitido = r.permissao !== 'proprietario' && f.permissoes.includes(r.permissao);
      assert.equal(x.status === 403, !permitido, `${nome} ${r.metodo} ${url}: ${x.status}`);
      assert.ok(x.status < 500, `${nome} ${r.metodo} ${url}: ${x.status}`);
    }
  }
});

test('proprietário abre todas as telas', async () => {
  for (const r of listaDeRotas().filter(r => r.metodo === 'get' && !ABERTAS.includes(r.caminho) && !r.caminho.includes(':'))) assert.equal((await nav['Proprietário'].abrir(`/admin${r.caminho}`)).status, 200, r.caminho);
  for (const t of ['vendas', 'mais-vendidos', 'cupons', 'estoque-baixo']) assert.equal((await nav['Proprietário'].abrir(`/admin/relatorios/${t}.csv`)).status, 200);
  for (const a of ['dia', 'semana', 'mes', 'x']) assert.equal((await nav['Proprietário'].abrir(`/admin?agrupar=${a}&de=2020-01-01&ate=2026-12-31`)).status, 200);
});

test('login: a senha sozinha não entra; código errado, repetido ou de outra etapa não vale', async () => {
  const f = equipe.Vendedor, n = new Navegador();
  await n.enviar('/admin/entrar', { email: f.email, senha: SENHA });
  assert.equal((await n.abrir('/admin/pedidos')).headers.location, '/admin/entrar');
  await n.abrir('/admin/verificar');
  assert.equal((await n.enviar('/admin/verificar', { codigo: '000000' })).status, 401);
  const codigo = codigoDoPasso(f.segredo, passoAtual());
  await q('UPDATE funcionarios SET totp_ultimo_passo = ? WHERE id = ?', [passoAtual() + 1, f.id]);
  assert.equal((await n.enviar('/admin/verificar', { codigo })).status, 401, 'código já usado');
  assert.equal((await new Navegador().enviar('/admin/verificar', { codigo })).headers.location, '/admin/entrar');
  await q('UPDATE funcionarios SET totp_ultimo_passo = 0, tentativas_falhas = 0 WHERE id = ?', [f.id]);
});

test('conta de cliente não abre o painel', async () => {
  const n = new Navegador();
  await n.enviar('/conta/cadastro', { nome: 'Cliente', email: 'gerente@teste.com.br', telefone: '31988887777', senha: SENHA, confirmar: SENHA, aceite: '1' });
  assert.equal((await n.abrir('/admin')).headers.location, '/admin/entrar');
});

test('bloqueio depois de 5 senhas erradas', async () => {
  const f = await criarFuncionario('Vendedor', 'bloqueio@teste.com.br'), n = new Navegador();
  for (let i = 0; i < 5; i++) assert.equal((await n.enviar('/admin/entrar', { email: f.email, senha: 'errada-errada' })).status, 401);
  assert.equal((await n.enviar('/admin/entrar', { email: f.email, senha: SENHA })).status, 401, 'nem a senha certa entra');
  await q('UPDATE funcionarios SET bloqueado_ate = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE id = ?', [f.id]);
  assert.equal((await n.enviar('/admin/entrar', { email: f.email, senha: SENHA })).headers.location, '/admin/verificar');
});

test('convite: primeiro acesso cria senha, ativa o código e dá códigos de reserva de uso único', async () => {
  const dono = nav['Proprietário'];
  enviados.length = 0;
  await dono.abrir('/admin/funcionarios/novo');
  const { id: perfil_id } = await um("SELECT id FROM perfis WHERE nome = 'Estoquista'");
  assert.equal((await dono.enviar('/admin/funcionarios/novo', { nome: 'Novo Estoquista', email: 'novo@teste.com.br', perfil_id, cargo: 'Estoque', admissao: '2026-01-10' })).status, 302);
  const token = JSON.stringify(enviados).match(/admin\/redefinir\?token=([\w-]+)/)[1], n = new Navegador();
  await n.abrir(`/admin/redefinir?token=${token}`);
  assert.equal((await n.enviar('/admin/redefinir', { token, senha: SENHA, confirmar: SENHA })).status, 302);
  assert.equal((await n.enviar('/admin/entrar', { email: 'novo@teste.com.br', senha: SENHA })).headers.location, '/admin/configurar-verificacao');
  const segredo = (await n.abrir('/admin/configurar-verificacao')).text.match(/<code>([A-Z2-7 ]+)<\/code>/)[1].replace(/ /g, '');
  assert.equal((await n.enviar('/admin/configurar-verificacao', { codigo: '123' })).status, 422);
  const r = await n.enviar('/admin/configurar-verificacao', { codigo: codigoDoPasso(segredo, passoAtual()) });
  const codigos = [...r.text.matchAll(/<code>([0-9A-F]{5}-[0-9A-F]{5})<\/code>/g)].map(m => m[1]);
  assert.equal(codigos.length, 8);
  const reserva = async () => { const x = new Navegador(); await x.enviar('/admin/entrar', { email: 'novo@teste.com.br', senha: SENHA }); await x.abrir('/admin/verificar'); return x.enviar('/admin/verificar', { codigo: codigos[0] }); };
  assert.equal((await reserva()).headers.location, '/admin');
  assert.equal((await reserva()).status, 401);
});

test('desativar o funcionário derruba o acesso na hora', async () => {
  const f = await criarFuncionario('Gerente', 'sai@teste.com.br'), n = await entrarNoPainel(f);
  assert.equal(n.resposta.status, 200);
  await nav['Proprietário'].abrir('/admin/funcionarios');
  await nav['Proprietário'].enviar(`/admin/funcionarios/${f.id}/alternar`);
  assert.equal((await n.abrir('/admin')).headers.location, '/admin/entrar');
});

test('a loja nunca fica sem proprietário', async () => {
  const dono = nav['Proprietário'], { id } = equipe['Proprietário'];
  assert.equal((await dono.enviar(`/admin/funcionarios/${id}/alternar`)).status, 409);
  const { id: perfil_id } = await um("SELECT id FROM perfis WHERE nome = 'Vendedor'");
  assert.equal((await dono.enviar(`/admin/funcionarios/${id}`, { nome: 'Dona Loja', email: 'proprietario@teste.com.br', perfil_id })).status, 409);
});

test('produto: cadastro, foto regravada, tamanhos, edição com auditoria, cópia e exclusão', async () => {
  const n = nav.Gerente, cat = await um("SELECT id FROM categorias WHERE slug = 'calcas'"), sub = await um("SELECT id FROM categorias WHERE slug = 'baggy'"), outra = await um("SELECT id FROM categorias WHERE slug = 'oversize'");
  const dados = { nome: 'Calça Baggy', descricao: 'Larga', categoria_id: cat.id, subcategoria_id: sub.id, preco: '1.199,90', peso_g: 700, altura_cm: 5, largura_cm: 25, comprimento_cm: 30 };
  await n.abrir('/admin/produtos/novo');
  assert.equal((await n.enviar('/admin/produtos/novo', { ...dados, subcategoria_id: outra.id })).status, 422);
  assert.equal((await n.enviar('/admin/produtos/novo', { ...dados, promocao: 1, preco_promocional: '1.200,00' })).status, 422);
  const url = (await n.enviar('/admin/produtos/novo', { ...dados, ativo: 1 })).headers.location, id = Number(url.split('/').pop());
  assert.deepEqual(await um('SELECT preco, ativo FROM produtos WHERE id = ?', [id]), { preco: 119990, ativo: 0 });

  const foto = await sharp({ create: { width: 900, height: 900, channels: 3, background: '#333' } }).withExif({ IFD0: { Copyright: 'segredo-do-exif' } }).jpeg().toBuffer();
  const enviar = (arquivo, nome) => n.agente.post(`${url}/imagens`).set('Accept', 'text/html').field('_csrf', n.token).attach('imagens', arquivo, nome);
  assert.equal((await enviar(foto, '../../foto.php.jpg')).status, 302);
  assert.equal((await enviar(Buffer.from('<?php echo 1; ?>'), 'x.jpg')).status, 422);
  assert.equal((await enviar(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'x.png')).status, 422);
  assert.equal((await n.agente.post(`${url}/imagens`).set('Accept', 'text/html').attach('imagens', foto, 'a.jpg')).status, 403, 'sem token');
  const { arquivo } = await um('SELECT arquivo FROM produto_imagens WHERE produto_id = ?', [id]);
  const publicada = await supertest(app).get(`/midia/${arquivo}-480.webp`);
  assert.equal(publicada.headers['content-type'], 'image/webp');
  assert.ok(!publicada.body.includes('segredo-do-exif'));

  const tamanhos = (await q("SELECT id FROM tamanhos WHERE slug IN ('40', '42')")).map(t => t.id), cor = await um("SELECT id FROM cores WHERE slug = 'azul'");
  await n.enviar(`${url}/variacoes`, { tamanhos, cores: cor.id, estoque: 5, estoque_minimo: 1 });
  await n.enviar(`${url}/variacoes`, { tamanhos, cores: cor.id, estoque: 5, estoque_minimo: 1 });
  assert.deepEqual((await q('SELECT estoque FROM produto_variacoes WHERE produto_id = ?', [id])).map(v => v.estoque), [5, 5], 'repetir não soma estoque');

  assert.equal((await n.enviar(url, { ...dados, preco: '999,00', ativo: 1 })).status, 302);
  assert.equal((await supertest(app).get('/produto/calca-baggy')).status, 200);
  const log = await um("SELECT funcionario_nome, antes, depois FROM auditoria WHERE entidade = 'produto' AND acao = 'editou' AND entidade_id = ?", [String(id)]);
  assert.deepEqual([log.funcionario_nome, log.antes.preco, log.depois.preco, log.depois.nome], ['Pessoa Gerente', 119990, 99900, undefined]);

  const imagem = await um('SELECT id FROM produto_imagens WHERE produto_id = ?', [id]), vermelho = await um("SELECT id FROM cores WHERE slug = 'vermelho'");
  assert.equal((await n.enviar(`${url}/imagens/cor`, { imagem_id: imagem.id, cor_id: vermelho.id })).status, 422, 'cor que o produto não tem');
  assert.equal((await n.enviar(`${url}/imagens/cor`, { imagem_id: imagem.id, cor_id: cor.id })).status, 302);
  assert.equal((await um('SELECT cor_id FROM produto_imagens WHERE id = ?', [imagem.id])).cor_id, cor.id);

  const copia = (await n.enviar(`${url}/duplicar`)).headers.location.split('/').pop();
  assert.deepEqual(await um('SELECT ativo, (SELECT SUM(estoque) FROM produto_variacoes WHERE produto_id = p.id) AS estoque FROM produtos p WHERE id = ?', [copia]), { ativo: 0, estoque: 0 });
  await n.enviar(`${url}/excluir`);
  assert.equal((await supertest(app).get('/produto/calca-baggy')).status, 404);
  assert.equal((await supertest(app).get(`/midia/${arquivo}-480.webp`)).status, 200, 'a cópia ainda usa a foto');
});

test('custo só aparece para quem pode ver', async () => {
  await q('UPDATE produtos SET custo = 4321 WHERE id = ?', [produto.id]);
  assert.ok((await nav.Gerente.abrir(`/admin/produtos/${produto.id}`)).text.includes('43,21'));
  assert.ok(!(await nav.Vendedor.abrir(`/admin/produtos/${produto.id}`)).text.includes('43,21'));
});

test('estoque: entrada, saída, ajuste e histórico', async () => {
  const n = nav.Estoquista, mover = (tipo, quantidade) => n.enviar('/admin/estoque', { variacao_id: produto.variacaoId, tipo, quantidade, motivo: 'Contagem' });
  await n.abrir('/admin/estoque');
  await mover('entrada', 5);
  assert.equal(await saldo(produto.variacaoId), 15);
  assert.equal((await mover('saida', 16)).status, 409);
  assert.equal((await mover('entrada', -3)).status, 422);
  await mover('ajuste', 8);
  assert.equal(await saldo(produto.variacaoId), 8);
  const u = await um('SELECT tipo, quantidade, saldo, funcionario_id FROM estoque_movimentos ORDER BY id DESC LIMIT 1');
  assert.deepEqual(u, { tipo: 'ajuste', quantidade: -7, saldo: 8, funcionario_id: equipe.Estoquista.id });
});

test('venda manual baixa o estoque, registra o vendedor e só dá desconto quem pode', async () => {
  const n = nav.Vendedor, antes = await saldo(produto.variacaoId);
  const venda = { origem: 'loja', forma: 'dinheiro', status: 'entregue', nome: 'Balcão', variacao: [produto.variacaoId, produto.variacaoId], quantidade: [1, 1] };
  await n.abrir('/admin/pedidos/novo');
  assert.equal((await n.enviar('/admin/pedidos/novo', { ...venda, desconto: '10,00' })).status, 403);
  assert.equal(await saldo(produto.variacaoId), antes);
  assert.equal((await n.enviar('/admin/pedidos/novo', { ...venda, total: 1, preco: 1 })).status, 302);
  const p = await um("SELECT total, status, funcionario_id FROM pedidos WHERE origem = 'loja' ORDER BY id DESC LIMIT 1");
  assert.deepEqual(p, { total: 20000, status: 'entregue', funcionario_id: equipe.Vendedor.id });
  assert.equal(await saldo(produto.variacaoId), antes - 2);
  const entrega = { cep: '30130-000', rua: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Belo Horizonte', uf: 'MG' }, zap = { ...venda, origem: 'whatsapp', status: 'pago', variacao: produto.variacaoId, quantidade: 1 };
  assert.equal((await n.enviar('/admin/pedidos/novo', { ...zap, ...entrega, rua: '' })).status, 422, 'endereço pela metade');
  const enviada = await n.enviar('/admin/pedidos/novo', { ...zap, ...entrega });
  assert.equal(enviada.status, 302);
  assert.ok((await n.abrir(enviada.headers.location)).text.includes('Belo Horizonte, MG'));
  const g = await nav.Gerente.enviar('/admin/pedidos/novo', { ...venda, desconto: '15,00', frete: '5,00' });
  assert.equal((await um('SELECT total FROM pedidos WHERE id = ?', [g.headers.location.split('/').pop()])).total, 19000);
  const achados = (await n.agente.get('/admin/pedidos/variacoes?q=cami')).body;
  assert.equal(achados[0].id, produto.variacaoId);
  assert.equal((await n.enviar('/admin/pedidos/novo', { ...venda, variacao: 'abc', quantidade: '-1' })).status, 422);
});

test('pedido do site: envio com rastreio, reembolso só com permissão e uma vez por saldo', async () => {
  const cliente = await criarCliente(), { pedido, codigo } = await comprar(cliente, produto, { forma: 'credito' });
  await cliente.enviar(`/pedido/${codigo}/simular`, { resultado: 'aprovar' });
  const url = `/admin/pedidos/${pedido.id}`, n = nav.Vendedor;
  await n.abrir(url);
  await n.enviar(`${url}/status`, { status: 'enviado', rastreio: 'BR123456789BR' });
  assert.deepEqual(await um('SELECT status, rastreio FROM pedidos WHERE id = ?', [pedido.id]), { status: 'enviado', rastreio: 'BR123456789BR' });
  assert.ok((await cliente.abrir(`/pedido/${codigo}`)).text.includes('BR123456789BR'));
  assert.equal((await n.enviar(`${url}/reembolso`, { valor: '10,00', disponivel: pedido.total })).status, 403);
  const g = nav.Gerente;
  assert.equal((await g.enviar(`${url}/reembolso`, { valor: '9.999,00', disponivel: pedido.total })).status, 422);
  assert.equal((await g.enviar(`${url}/reembolso`, { valor: '10,00', disponivel: pedido.total })).status, 302);
  assert.equal((await g.enviar(`${url}/reembolso`, { valor: '10,00', disponivel: pedido.total })).status, 409, 'clique repetido');
  assert.equal((await um('SELECT reembolsado FROM pagamentos WHERE pedido_id = ?', [pedido.id])).reembolsado, 1000);
});

test('cadastros simples: criar, validar, ordenar, impedir exclusão em uso', async () => {
  const n = nav.Gerente;
  await n.abrir('/admin/cupons/novo');
  assert.equal((await n.enviar('/admin/cupons/novo', { codigo: 'volta20', tipo: 'percentual', valor: '95', ativo: 1 })).status, 422);
  assert.equal((await n.enviar('/admin/cupons/novo', { codigo: 'volta20', tipo: 'percentual', valor: '20', ativo: 1 })).status, 302);
  assert.equal((await n.enviar('/admin/cupons/novo', { codigo: 'VOLTA20', tipo: 'fixo', valor: '20', ativo: 1 })).status, 422);
  assert.deepEqual(await um("SELECT tipo, valor, minimo FROM cupons WHERE codigo = 'VOLTA20'"), { tipo: 'percentual', valor: 20, minimo: 0 });

  assert.equal((await n.enviar('/admin/marcas/novo', { nome: 'Marca A', no_menu: 1, ativo: 1 })).status, 302);
  await n.enviar('/admin/marcas/novo', { nome: 'Marca B', no_menu: 1, ativo: 1 });
  const b = await um("SELECT id FROM marcas WHERE nome = 'Marca B'");
  await n.enviar(`/admin/marcas/${b.id}/mover`, { direcao: 'subir' });
  assert.deepEqual((await q('SELECT nome FROM marcas ORDER BY ordem')).map(m => m.nome), ['Marca B', 'Marca A']);
  assert.ok((await new Navegador().abrir('/')).text.includes('Marca B'), 'o menu do site muda na hora');

  const camisas = await um("SELECT id FROM categorias WHERE slug = 'camisas'");
  assert.equal((await n.enviar(`/admin/categorias/${camisas.id}/excluir`)).status, 409);
  assert.equal((await n.enviar('/admin/frete/novo', { nome: 'Sul', ufs: 'rs, sc XX', valor: '10', prazo_min: 1, prazo_max: 2, ativo: 1 })).status, 422);
  assert.equal((await n.enviar('/admin/frete/novo', { nome: 'Sul', ufs: 'rs, sc', valor: '10', prazo_min: 1, prazo_max: 2, ativo: 1 })).status, 302);
  assert.equal((await um("SELECT ufs FROM frete_regras WHERE nome = 'Sul'")).ufs, 'RS,SC');
  assert.equal((await n.enviar('/admin/promocoes/novo', { nome: 'P', percentual: 10, alvo: 'marca', ativo: 1 })).status, 422);
  assert.equal((await n.enviar('/admin/banners/novo', { titulo: 'B', link: 'javascript:alert(1)', ativo: 1 })).status, 422);
});

test('novidades: só recebe quem autorizou, uma vez, com link para sair; WhatsApp sai pela equipe', async () => {
  await q('DELETE FROM novidades');
  for (const [nome, whatsapp, sufixo] of [['Ana Lima', '34988880001', 'a'], ['Beto <b>', null, 'b'], ['Caio Saiu', '34988880003', 'c']]) {
    await Conteudo.inscrever({ nome, whatsapp, email: `${sufixo}@novidades.com.br` });
  }
  const { token } = await um("SELECT token FROM novidades WHERE email = 'c@novidades.com.br'");
  await Conteudo.cancelarInscricao(token);
  await q("INSERT INTO cupons (codigo, tipo, valor) VALUES ('NOVO15', 'percentual', 15)");
  const n = nav.Gerente, dados = { assunto: 'Oi, {nome}', mensagem: 'Chegou coisa nova.\n\nCorre!', cupom: 'NOVO15', link: '/lancamentos' };
  assert.ok((await n.abrir('/admin/novidades/nova')).text.includes('NOVO15'));
  assert.equal((await n.enviar('/admin/novidades/nova', { ...dados, acao: 'enviar' })).status, 422, 'sem canal');
  assert.equal((await n.enviar('/admin/novidades/nova', { ...dados, por_email: '1', link: 'javascript:alert(1)' })).status, 422);
  enviados.length = 0;
  assert.equal((await n.enviar('/admin/novidades/nova', { ...dados, acao: 'teste' })).status, 200);
  assert.deepEqual(enviados.map(e => e.para), [equipe.Gerente.email]);

  enviados.length = 0;
  const criada = await n.enviar('/admin/novidades/nova', { ...dados, por_email: '1', por_whatsapp: '1', acao: 'enviar' });
  assert.equal(criada.status, 302);
  assert.equal(await enviarFila(), 2);
  assert.equal(await enviarFila(), 0, 'ninguém recebe duas vezes');
  assert.deepEqual(enviados.map(e => e.para).sort(), ['a@novidades.com.br', 'b@novidades.com.br']);
  assert.equal(enviados[0].assunto, 'Oi, Ana');
  assert.ok(['NOVO15', '/lancamentos', '/novidades/cancelar?token='].every(t => enviados[0].texto.includes(t)));

  const url = criada.headers.location, { text } = await n.abrir(url);
  assert.equal(text.match(/wa\.me/g).length, 1, 'só quem tem WhatsApp e não cancelou');
  assert.ok(decodeURIComponent(text).includes('Para não receber mais'));
  const envio = text.match(/whatsapp\/(\d+)"/)[1];
  await n.enviar(`${url}/whatsapp/${envio}`);
  assert.ok((await n.abrir(url)).text.includes('Aberta em'));
});

test('endereços do site: tudo que está na lista abre', async () => {
  const { text } = await nav.Estoquista.abrir('/admin/links'), visitante = new Navegador();
  const urls = [...text.matchAll(/data-copiar="([^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'));
  assert.ok(urls.length > 40 && urls.includes('/categoria/tenis') && urls.includes('/categoria/camisas/oversize'));
  for (const u of urls) assert.ok((await visitante.abrir(u)).status < 400, u);
});

test('configurações aparecem no site', async () => {
  const n = nav['Proprietário'];
  await n.abrir('/admin/configuracoes');
  assert.equal((await n.enviar('/admin/configuracoes/loja', { cnpj: '11.222.333/0001-82' })).status, 422);
  assert.equal((await n.enviar('/admin/configuracoes/loja', { whatsapp: '(31) 98888-7777', email: 'loja@teste.com.br', horario_segunda: '08:00 às 18:00', aviso_topo: 'Loja nova <b>', cnpj: '11.222.333/0001-81' })).status, 302);
  assert.equal((await n.enviar('/admin/configuracoes/pagamento', { pix_percentual: 5, parcelas: 3, minutos_reserva: 30, boleto_dias: 3 })).status, 302);
  await n.enviar('/admin/configuracoes/politicas', { politica_trocas: '## Prazo\n\nTeste <b>x</b>' });
  const { text } = await new Navegador().abrir('/politicas/trocas-e-devolucoes');
  assert.ok(text.includes('wa.me/5531988887777') && text.includes('&lt;b&gt;x'));
  assert.ok((await new Navegador().abrir('/contato')).text.includes('08:00 às 18:00'));
  await n.enviar('/admin/configuracoes/frete', { frete_gratis_acima: '299,90' });
  const inicio = (await new Navegador().abrir('/')).text;
  assert.ok(['Loja nova &lt;b&gt;', '5% de desconto no Pix', 'Até 3x sem juros', 'Frete grátis acima de R$'].every(t => inicio.includes(t)));
  await n.enviar('/admin/configuracoes/frete', { frete_gratis_acima: '' });
  assert.ok((await new Navegador().abrir(`/produto/${produto.slug}`)).text.includes('95,00'));
});

test('permissão retirada do perfil vale na próxima página', async () => {
  const { id } = await um("SELECT id FROM perfis WHERE nome = 'Vendedor'"), dono = nav['Proprietário'];
  assert.equal((await nav.Vendedor.abrir('/admin/pedidos')).status, 200);
  await dono.abrir('/admin/perfis');
  await dono.enviar(`/admin/perfis/${id}`, { permissoes: ['produtos.ver', 'inventada'] });
  assert.equal((await nav.Vendedor.abrir('/admin/pedidos')).status, 403);
  assert.deepEqual((await Funcionario.perfil(id)).permissoes, ['produtos.ver']);
});

test('auditoria não guarda segredos', async () => {
  const tudo = JSON.stringify(await q('SELECT * FROM auditoria'));
  assert.ok(!/argon2|totp_|senha_hash|codigos_reserva/.test(tudo));
  assert.ok((await nav['Proprietário'].abrir('/admin/auditoria')).text.includes('Pessoa Gerente'));
});

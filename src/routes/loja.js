import { Router, json, urlencoded } from 'express';
import * as carrinho from '../controllers/loja/carrinho.js';
import * as checkout from '../controllers/loja/checkout.js';
import * as conta from '../controllers/loja/conta.js';
import * as paginas from '../controllers/loja/paginas.js';
import * as pontos from '../controllers/loja/pontos.js';
import * as vitrine from '../controllers/loja/vitrine.js';
import { gravarAntesDeRedirecionar, sessaoLoja } from '../config/sessao.js';
import { exigirCliente } from '../middlewares/cliente.js';
import * as limites from '../middlewares/limites.js';
import { locaisLoja } from '../middlewares/locais.js';
import { csrf } from '../middlewares/seguranca.js';

const r = Router();

r.get('/robots.txt', paginas.robots);
r.get('/sitemap.xml', paginas.sitemap);

// extended: false. Campos repetidos viram lista; objetos aninhados não são aceitos.
r.use(sessaoLoja, gravarAntesDeRedirecionar, urlencoded({ extended: false, limit: '60kb', parameterLimit: 200 }), json({ limit: '20kb' }), csrf, locaisLoja);

r.get('/', vitrine.inicio);
r.get('/produtos', vitrine.colecao('todos', 'Todos os produtos'));
r.get('/lancamentos', vitrine.colecao('lancamentos', 'Lançamentos', 'recentes'));
r.get('/mais-vendidos', vitrine.colecao('mais-vendidos', 'Mais vendidos'));
r.get('/promocoes', vitrine.colecao('promocoes', 'Promoções'));
r.get('/busca', vitrine.busca);
r.get('/categoria/:categoria', vitrine.categoria);
r.get('/categoria/:categoria/:sub', vitrine.categoria);
r.get('/produto/:slug', vitrine.produto);
r.post('/produto/:slug/avise-me', limites.formulario, vitrine.avisarQuandoChegar);

r.get('/carrinho', carrinho.ver);
r.post('/carrinho', carrinho.adicionar);
r.post('/carrinho/quantidade', carrinho.alterar);
r.post('/carrinho/remover', carrinho.remover);
r.post('/carrinho/cupom', limites.cupom, carrinho.cupom);
r.post('/carrinho/frete', limites.consulta, carrinho.frete);
r.post('/frete', limites.consulta, carrinho.cotarProduto);
r.get('/cep/:cep', limites.consulta, carrinho.endereco);

r.get('/checkout', checkout.ver);
r.post('/checkout', limites.consulta, checkout.enviar);
r.get('/pedido/:codigo', limites.consulta, checkout.pedido);
r.get('/pedido/:codigo/status', checkout.carregarPedido, checkout.status);
r.post('/pedido/:codigo/pagar', limites.checkout, checkout.carregarPedido, checkout.pagar);
r.post('/pedido/:codigo/cancelar', limites.checkout, checkout.carregarPedido, checkout.cancelar);
r.post('/pedido/:codigo/vincular', limites.checkout, checkout.carregarPedido, checkout.vincular);
r.post('/pedido/:codigo/simular', checkout.carregarPedido, checkout.simular);
r.post('/pedido/:codigo/devolucao', limites.formulario, checkout.carregarPedido, checkout.solicitarDevolucao);

r.use('/conta/entrar', conta.pedirAceite);
r.get('/conta/entrar', conta.telaEntrar);
r.post('/conta/entrar', limites.entrar, conta.entrar);
r.get('/conta/cadastro', conta.telaCadastro);
r.post('/conta/cadastro', limites.cadastro, conta.cadastrar);
r.get('/conta/esqueci', conta.telaEsqueci);
r.post('/conta/esqueci', limites.recuperar, conta.esqueci);
r.get('/conta/redefinir', conta.telaRedefinir);
r.post('/conta/redefinir', limites.formulario, conta.redefinir);
r.post('/conta/sair', conta.sair);

r.use('/conta', exigirCliente);
r.get('/conta', conta.inicio);
r.get('/conta/avisos', conta.avisos);
r.get('/conta/dados', conta.telaDados);
r.post('/conta/dados', conta.salvarDados);
r.get('/conta/confirmar-email', limites.consulta, conta.confirmarEmail);
r.post('/conta/confirmar-email', limites.recuperar[0], conta.pedirConfirmacao);
r.post('/conta/senha', limites.entrar, conta.trocarSenha);
r.get('/conta/enderecos', conta.enderecos);
r.get('/conta/enderecos/novo', conta.telaEndereco);
r.post('/conta/enderecos/novo', conta.salvarEndereco);
r.get('/conta/enderecos/:id', conta.telaEndereco);
r.post('/conta/enderecos/:id', conta.salvarEndereco);
r.post('/conta/enderecos/:id/remover', conta.removerEndereco);
r.get('/conta/avaliar', conta.telaAvaliar);
r.post('/conta/avaliar', limites.formulario, conta.avaliar);
r.get('/conta/meus-dados.json', conta.exportar);
r.post('/conta/excluir', limites.entrar, conta.excluir);

r.get('/pontos', pontos.ver);
r.post('/pontos/trocar', limites.checkout, pontos.trocar);

r.get('/avaliacoes', paginas.avaliacoes);
r.get('/contato', paginas.contato);
r.post('/contato', limites.formulario, paginas.enviarContato);
r.get('/politicas/:nome', paginas.politica);
r.post('/novidades', limites.formulario, paginas.inscrever);
r.get('/novidades/cancelar', paginas.confirmarCancelamento);
r.post('/novidades/cancelar', limites.formulario, paginas.cancelar);

export default r;

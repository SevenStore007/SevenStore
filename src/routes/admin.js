import { Router, urlencoded } from 'express';
import { gravarAntesDeRedirecionar, sessaoAdmin } from '../config/sessao.js';
import * as acesso from '../controllers/admin/acesso.js';
import * as configuracoes from '../controllers/admin/configuracoes.js';
import { crud } from '../controllers/admin/crud.js';
import * as equipe from '../controllers/admin/equipe.js';
import * as estoque from '../controllers/admin/estoque.js';
import * as novidades from '../controllers/admin/novidades.js';
import * as painel from '../controllers/admin/painel.js';
import * as pedidos from '../controllers/admin/pedidos.js';
import * as pontos from '../controllers/admin/pontos.js';
import * as produtos from '../controllers/admin/produtos.js';
import * as reposicao from '../controllers/admin/reposicao.js';
import { RECURSOS } from '../controllers/admin/recursos.js';
import * as relacionamento from '../controllers/admin/relacionamento.js';
import { arquivos, carregarFuncionario, exigir, exigirEntrada, locaisAdmin, qualquerFuncionario, soProprietario } from '../middlewares/admin.js';
import * as limites from '../middlewares/limites.js';
import { csrf } from '../middlewares/seguranca.js';

const r = Router();
r.use(sessaoAdmin, gravarAntesDeRedirecionar, carregarFuncionario, urlencoded({ extended: false, limit: '200kb', parameterLimit: 400 }), arquivos, csrf, locaisAdmin);

// Antes de entrar
r.get('/entrar', acesso.telaEntrar);
r.post('/entrar', limites.entrar, acesso.entrar);
r.get('/verificar', acesso.telaVerificar);
r.post('/verificar', limites.verificacao, acesso.verificar);
r.get('/configurar-verificacao', acesso.telaConfigurar);
r.post('/configurar-verificacao', limites.verificacao, acesso.configurar);
r.get('/esqueci', acesso.telaEsqueci);
r.post('/esqueci', limites.recuperar, acesso.esqueci);
r.get('/redefinir', acesso.telaRedefinir);
r.post('/redefinir', limites.formulario, acesso.redefinir);

// Daqui para baixo, só com a sessão completa, e cada rota declara a permissão.
r.use(exigirEntrada);
r.post('/sair', qualquerFuncionario, acesso.sair);
r.get('/', qualquerFuncionario, painel.inicio);
r.get('/minha-conta', qualquerFuncionario, acesso.telaMinhaConta);
r.post('/minha-conta/senha', qualquerFuncionario, limites.entrar, acesso.trocarSenha);
r.get('/relatorios/:tipo.csv', exigir('relatorios.ver'), painel.exportar);
r.get('/links', qualquerFuncionario, painel.links);
r.get('/auditoria', exigir('auditoria.ver'), painel.auditoria);

r.get('/produtos', exigir('produtos.ver'), produtos.lista);
r.get('/produtos/novo', exigir('produtos.editar'), produtos.novo);
r.post('/produtos/novo', exigir('produtos.editar'), produtos.salvar);
r.get('/produtos/:id', exigir('produtos.ver'), produtos.editar);
r.post('/produtos/:id', exigir('produtos.editar'), produtos.salvar);
r.post('/produtos/:id/duplicar', exigir('produtos.editar'), produtos.duplicar);
r.post('/produtos/:id/visibilidade', exigir('produtos.editar'), produtos.visibilidade);
r.post('/produtos/:id/disponibilidade', exigir('produtos.editar'), produtos.disponibilidade);
r.post('/produtos/:id/excluir', exigir('produtos.editar'), produtos.excluir);
r.post('/produtos/:id/imagens', exigir('produtos.editar'), produtos.enviarImagens);
r.post('/produtos/:id/imagens/mover', exigir('produtos.editar'), produtos.moverImagem);
r.post('/produtos/:id/imagens/cor', exigir('produtos.editar'), produtos.corImagem);
r.post('/produtos/:id/imagens/remover', exigir('produtos.editar'), produtos.removerImagem);
r.post('/produtos/:id/variacoes', exigir('produtos.editar'), produtos.criarVariacoes);
r.post('/produtos/:id/variacoes/salvar', exigir('produtos.editar'), produtos.salvarVariacao);

r.get('/estoque', exigir('estoque.ver'), estoque.lista);
r.post('/estoque', exigir('estoque.movimentar'), estoque.movimentar);
r.get('/estoque/historico', exigir('estoque.ver'), estoque.historico);

r.get('/pedidos', exigir('pedidos.ver'), pedidos.lista);
r.get('/pedidos/novo', exigir('pedidos.criar'), (req, res) => pedidos.telaNovo(req, res));
r.post('/pedidos/novo', exigir('pedidos.criar'), pedidos.criar);
r.get('/pedidos/variacoes', exigir('pedidos.criar'), pedidos.buscarVariacoes);
r.get('/pedidos/:id', exigir('pedidos.ver'), pedidos.ver);
r.post('/pedidos/:id/status', exigir('pedidos.editar'), pedidos.mudarStatus);
r.post('/pedidos/:id/rastreio', exigir('pedidos.editar'), pedidos.salvarRastreio);
r.post('/pedidos/:id/etiqueta', exigir('pedidos.editar'), limites.consulta, pedidos.criarEtiqueta);
r.post('/pedidos/:id/etiqueta/atualizar', exigir('pedidos.editar'), limites.consulta, pedidos.atualizarEtiqueta);
r.post('/pedidos/:id/alerta', exigir('pedidos.editar'), pedidos.resolverAlerta);
r.post('/pedidos/:id/anonimizar', exigir('clientes.editar'), pedidos.anonimizar);
r.post('/pedidos/:id/reembolso', exigir('pedidos.reembolsar'), pedidos.reembolsar);
r.post('/pedidos/:id/devolucoes', exigir('pedidos.editar'), pedidos.abrirDevolucao);
r.get('/devolucoes', exigir('pedidos.ver'), pedidos.devolucoes);
r.post('/devolucoes/:id', exigir('pedidos.editar'), pedidos.resolverDevolucao);

r.get('/clientes', exigir('clientes.ver'), relacionamento.clientes);
r.get('/clientes/:id', exigir('clientes.ver'), relacionamento.cliente);
r.post('/clientes/:id/anonimizar', exigir('clientes.editar'), relacionamento.anonimizar);
r.post('/clientes/:id/pontos', exigir('pontos.editar'), pontos.ajustar);
r.get('/pontos', exigir('pontos.editar'), pontos.ver);
r.post('/pontos/regra', exigir('pontos.editar'), pontos.salvarRegra);
r.post('/pontos/alternar', exigir('pontos.editar'), pontos.alternar);
r.post('/pontos/trocas/:id', exigir('pontos.editar'), pontos.resolver);
r.get('/avaliacoes', exigir('avaliacoes.moderar'), relacionamento.avaliacoes);
r.post('/avaliacoes/:id', exigir('avaliacoes.moderar'), relacionamento.moderar);
r.get('/mensagens', exigir('mensagens.ver'), relacionamento.mensagens);
r.get('/mensagens.csv', exigir('mensagens.ver'), relacionamento.exportarMensagens);
r.post('/mensagens/:id/lida', exigir('mensagens.ver'), relacionamento.marcarMensagem);
r.post('/mensagens/:id/excluir', exigir('mensagens.ver'), relacionamento.excluirMensagem);
r.get('/reposicao', exigir('mensagens.ver'), reposicao.lista);
r.post('/reposicao/:id', exigir('mensagens.ver'), reposicao.marcarConversa);
r.get('/novidades', exigir('mensagens.ver'), novidades.lista);
r.get('/novidades.csv', exigir('mensagens.ver'), novidades.exportar);
r.get('/novidades/nova', exigir('novidades.enviar'), novidades.nova);
r.post('/novidades/nova', exigir('novidades.enviar'), limites.formulario, novidades.criar);
r.get('/novidades/:id', exigir('novidades.enviar'), novidades.ver);
r.post('/novidades/:id/parar', exigir('novidades.enviar'), novidades.parar);
r.post('/novidades/:id/repetir', exigir('novidades.enviar'), novidades.repetir);
r.post('/novidades/:id/whatsapp/:envio', exigir('novidades.enviar'), novidades.marcarConversa);

r.get('/configuracoes', exigir('configuracoes.editar'), configuracoes.ver);
r.post('/configuracoes/integracoes/:servico', exigir('configuracoes.editar'), limites.consulta, configuracoes.testar);
r.post('/configuracoes/:secao', exigir('configuracoes.editar'), configuracoes.salvar);

for (const recurso of RECURSOS) {
  const c = crud(recurso), base = `/${recurso.chave}`, guarda = exigir(recurso.permissao);
  r.get(base, guarda, c.lista);
  r.get(`${base}/novo`, guarda, c.novo);
  r.post(`${base}/novo`, guarda, c.criar);
  r.get(`${base}/:id`, guarda, c.editar);
  r.post(`${base}/:id`, guarda, c.atualizar);
  r.post(`${base}/:id/mover`, guarda, c.mover);
  r.post(`${base}/:id/excluir`, guarda, c.excluir);
}

r.get('/funcionarios', soProprietario, equipe.lista);
r.get('/funcionarios/novo', soProprietario, equipe.novo);
r.post('/funcionarios/novo', soProprietario, equipe.salvar);
r.get('/funcionarios/:id', soProprietario, equipe.editar);
r.post('/funcionarios/:id', soProprietario, equipe.salvar);
r.post('/funcionarios/:id/alternar', soProprietario, equipe.alternar);
r.post('/funcionarios/:id/redefinir', soProprietario, equipe.redefinirAcesso);
r.get('/perfis', soProprietario, equipe.perfis);
r.post('/perfis/:id', soProprietario, equipe.salvarPerfil);

export default r;

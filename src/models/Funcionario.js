import { q, transacao, um } from '../config/db.js';

export const PERMISSOES = {
  'relatorios.ver': 'Ver visão geral de vendas e relatórios',
  'produtos.ver': 'Consultar produtos',
  'produtos.editar': 'Cadastrar e editar produtos e preços',
  'custos.ver': 'Ver e editar o custo dos produtos',
  'catalogo.editar': 'Gerenciar categorias, marcas, cores e tamanhos',
  'estoque.ver': 'Consultar estoque e histórico',
  'estoque.movimentar': 'Registrar entradas, saídas e ajustes',
  'pedidos.ver': 'Consultar pedidos',
  'pedidos.criar': 'Registrar vendas manuais',
  'pedidos.editar': 'Atualizar status, rastreio, trocas e devoluções',
  'pedidos.desconto': 'Dar desconto em venda manual',
  'pedidos.reembolsar': 'Reembolsar pagamentos',
  'clientes.ver': 'Consultar clientes',
  'clientes.editar': 'Remover dados de clientes a pedido (LGPD)',
  'conteudo.editar': 'Gerenciar banners',
  'cupons.editar': 'Gerenciar cupons e promoções',
  'frete.editar': 'Gerenciar regras de frete',
  'configuracoes.editar': 'Editar dados da loja, pagamento e políticas',
  'avaliacoes.moderar': 'Moderar e responder avaliações',
  'mensagens.ver': 'Ler mensagens e inscritos nas novidades',
  'pontos.editar': 'Gerenciar o programa de pontos, os prêmios e as trocas',
  'novidades.enviar': 'Enviar promoções a quem autorizou receber',
  'auditoria.ver': 'Consultar o registro de auditoria'
};

const BASE = 'SELECT f.*, p.nome AS perfil, p.proprietario, p.permissoes FROM funcionarios f JOIN perfis p ON p.id = f.perfil_id';
export const porId = id => um(`${BASE} WHERE f.id = ?`, [id]);
export const porEmail = email => um(`${BASE} WHERE f.email = ?`, [email]);
export const listar = () => q(`${BASE} ORDER BY f.ativo DESC, f.nome`);
export const pode = (funcionario, permissao) => Boolean(funcionario && (funcionario.proprietario || funcionario.permissoes.includes(permissao)));

const CAMPOS = ['nome', 'email', 'telefone', 'cargo', 'admissao', 'perfil_id'];
export async function criar(dados) {
  const { insertId } = await q(`INSERT INTO funcionarios (${CAMPOS.join(', ')}) VALUES (?,?,?,?,?,?)`, CAMPOS.map(c => dados[c] ?? null));
  return insertId;
}
export const atualizar = (id, dados) => q(`UPDATE funcionarios SET ${CAMPOS.map(c => `${c} = ?`).join(', ')} WHERE id = ?`, [...CAMPOS.map(c => dados[c] ?? null), id]);
export const definirAtivo = (id, ativo) => q('UPDATE funcionarios SET ativo = ? WHERE id = ?', [ativo ? 1 : 0, id]);
export const definirSenha = (id, hash) => q('UPDATE funcionarios SET senha_hash = ?, tentativas_falhas = 0, bloqueado_ate = NULL WHERE id = ?', [hash, id]);

export const guardarTotp = (id, segredoCifrado) => q('UPDATE funcionarios SET totp_segredo = ?, totp_ativo = 0, totp_ultimo_passo = NULL WHERE id = ?', [segredoCifrado, id]);
export const ativarTotp = (id, passo, codigos) => q('UPDATE funcionarios SET totp_ativo = 1, totp_ultimo_passo = ?, codigos_reserva = ? WHERE id = ?', [passo, JSON.stringify(codigos), id]);
export const zerarTotp = id => q('UPDATE funcionarios SET totp_segredo = NULL, totp_ativo = 0, totp_ultimo_passo = NULL, codigos_reserva = NULL WHERE id = ?', [id]);

/** Atômico: se o mesmo código chegar duas vezes ao mesmo tempo, só a primeira passa. */
export const usarPasso = async (id, passo) => (await q('UPDATE funcionarios SET totp_ultimo_passo = ? WHERE id = ? AND (totp_ultimo_passo IS NULL OR totp_ultimo_passo < ?)', [passo, id, passo])).affectedRows === 1;
export const usarCodigoReserva = (id, hash) => transacao(async () => {
  const f = await um('SELECT codigos_reserva FROM funcionarios WHERE id = ? FOR UPDATE', [id]);
  if (!f?.codigos_reserva?.includes(hash)) return false;
  await q('UPDATE funcionarios SET codigos_reserva = ? WHERE id = ?', [JSON.stringify(f.codigos_reserva.filter(c => c !== hash)), id]);
  return true;
});

const LIMITE_FALHAS = 5, MINUTOS_BLOQUEIO = 15;
export const registrarFalha = id => q(`UPDATE funcionarios SET
    bloqueado_ate = IF(tentativas_falhas + 1 >= ${LIMITE_FALHAS}, UTC_TIMESTAMP() + INTERVAL ${MINUTOS_BLOQUEIO} MINUTE, bloqueado_ate),
    tentativas_falhas = IF(tentativas_falhas + 1 >= ${LIMITE_FALHAS}, 0, tentativas_falhas + 1) WHERE id = ?`, [id]);
export const registrarAcesso = id => q('UPDATE funcionarios SET tentativas_falhas = 0, bloqueado_ate = NULL, ultimo_acesso = UTC_TIMESTAMP() WHERE id = ?', [id]);
export const bloqueado = f => Boolean(f.bloqueado_ate && new Date(f.bloqueado_ate) > new Date());

export const outrosProprietarios = async id => (await um('SELECT COUNT(*) AS n FROM funcionarios f JOIN perfis p ON p.id = f.perfil_id WHERE p.proprietario = 1 AND f.ativo = 1 AND f.id <> ?', [id])).n;

export const perfis = () => q('SELECT p.*, (SELECT COUNT(*) FROM funcionarios WHERE perfil_id = p.id) AS pessoas FROM perfis p ORDER BY proprietario DESC, id');
export const perfil = id => um('SELECT * FROM perfis WHERE id = ?', [id]);
export const salvarPermissoes = (id, lista) => q('UPDATE perfis SET permissoes = ? WHERE id = ? AND proprietario = 0', [JSON.stringify(lista), id]);

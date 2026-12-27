// Cria o primeiro proprietário. A senha é digitada aqui e nunca aparece na tela, no histórico ou no código.
import { pool, q, um } from '../src/config/db.js';
import { hashSenha } from '../src/utils/cripto.js';
import { ErroNegocio } from '../src/utils/erros.js';
import { encerrarPerguntas, perguntar } from './perguntar.js';
import { email, senhaNova, texto, validar, z } from '../src/utils/validacao.js';

try {
  const existe = await um('SELECT f.id FROM funcionarios f JOIN perfis p ON p.id = f.perfil_id WHERE p.proprietario = 1 LIMIT 1');
  if (existe) throw new ErroNegocio('Já existe um proprietário. Novos funcionários são cadastrados por ele, dentro do painel.');
  const d = validar(z.object({ nome: texto(120, 3), email }), { nome: await perguntar('Nome completo: '), email: await perguntar('E-mail: ') });
  const { senha } = validar(z.object({ senha: senhaNova }), { senha: await perguntar('Senha (10 caracteres ou mais): ', { esconder: true }) });
  if (senha !== await perguntar('Repita a senha: ', { esconder: true })) throw new ErroNegocio('As senhas não são iguais.');
  const perfil = await um('SELECT id FROM perfis WHERE proprietario = 1');
  await q('INSERT INTO funcionarios (nome, email, cargo, perfil_id, senha_hash) VALUES (?, ?, ?, ?, ?)', [d.nome, d.email, 'Proprietário', perfil.id, await hashSenha(senha)]);
  console.log('Proprietário criado. Entre em /admin para configurar a verificação em duas etapas.');
} catch (erro) {
  if (!(erro instanceof ErroNegocio)) throw erro;
  console.error(erro.message, Object.values(erro.campos).join(' '));
  process.exitCode = 1;
} finally {
  encerrarPerguntas();
  await pool.end();
}

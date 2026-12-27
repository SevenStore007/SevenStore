import { avisarNaProxima } from '../../middlewares/locais.js';
import { esquecerMenu } from '../../models/Catalogo.js';
import * as Recurso from '../../models/Recurso.js';
import { auditar } from '../../services/auditoria.js';
import * as imagens from '../../services/imagens.js';
import { ErroNegocio, naoEncontrado } from '../../utils/erros.js';
import { id as esquemaId, validar, z } from '../../utils/validacao.js';

const maiuscula = t => t[0].toUpperCase() + t.slice(1);

/** Telas e ações de um cadastro simples, a partir da definição em recursos.js. */
export function crud(r) {
  const base = `/admin/${r.chave}`;
  const esquema = z.object(Object.fromEntries(r.campos.map(c => [c.nome, c.esquema])));

  async function item(req) {
    const i = await Recurso.porId(r, validar(z.object({ id: esquemaId }), { id: req.params.id }).id);
    if (!i) throw naoEncontrado('Cadastro não encontrado.');
    return i;
  }

  async function formulario(res, atual, { dados, erros = {}, mensagem = null } = {}) {
    const campos = await Promise.all(r.campos.map(async c => ({
      ...c, obrigatorio: !c.opcional, opcoes: c.opcoes && await c.opcoes(atual), sugestoes: c.sugestoes && await c.sugestoes(),
      valor: dados ? dados[c.nome] : atual ? (c.formato ? c.formato(atual[c.nome], atual) : atual[c.nome]) : c.padrao
    })));
    res.render('admin/crud/form', { titulo: atual ? `Editar ${r.singular}` : `Cadastrar ${r.singular}`, r, base, campos, atual, erros, mensagem });
  }

  async function salvar(req, res, atual) {
    const novas = [];
    try {
      const dados = await (r.preparar || (d => d))(validar(esquema, req.body), atual);
      for (const a of r.arquivos || []) {
        const enviado = req.files?.find(f => f.fieldname === a.nome && f.size);
        if (enviado) novas.push([a.nome, dados[a.nome] = await imagens.salvar(enviado.buffer, a.tipo)]);
        else if (a.obrigatorio && !atual?.[a.nome]) throw new ErroNegocio('Envie a imagem.', { campos: { [a.nome]: 'Envie a imagem.' } });
      }
      if (!atual && r.ordenavel) dados.ordem = await Recurso.proximaOrdem(r);
      let id = atual?.id;
      try {
        if (atual) await Recurso.atualizar(r, id, dados);
        else id = await Recurso.inserir(r, dados);
      } catch (erro) {
        if (erro.code !== 'ER_DUP_ENTRY') throw erro;
        const campo = r.campos[0].nome;
        throw new ErroNegocio('Já existe um cadastro com esse nome.', { campos: { [campo]: 'Já existe.' } });
      }
      for (const [campo] of novas) if (atual?.[campo]) await imagens.remover(atual[campo]);
      esquecerMenu();
      await auditar(req, atual ? 'editou' : 'criou', r.singular, id, atual, dados);
      avisarNaProxima(req, `${maiuscula(r.singular)}: cadastro salvo.`);
      res.redirect(base);
    } catch (erro) {
      for (const [, nome] of novas) await imagens.remover(nome);
      if (!(erro instanceof ErroNegocio)) throw erro;
      res.status(erro.status);
      return formulario(res, atual, { dados: req.body, erros: erro.campos, mensagem: erro.message });
    }
  }

  return {
    lista: async (req, res) => res.render('admin/crud/lista', { titulo: r.titulo, r, base, linhas: await r.listar() }),
    novo: (req, res) => formulario(res, null),
    criar: (req, res) => salvar(req, res, null),
    editar: async (req, res) => formulario(res, await item(req)),
    atualizar: async (req, res) => salvar(req, res, await item(req)),
    async mover(req, res) {
      await Recurso.mover(r, await item(req), req.body.direcao === 'subir' ? -1 : 1);
      esquecerMenu();
      res.redirect(base);
    },
    async excluir(req, res) {
      const atual = await item(req);
      try {
        await Recurso.excluir(r, atual.id);
      } catch (erro) {
        if (erro.code !== 'ER_ROW_IS_REFERENCED_2') throw erro;
        throw new ErroNegocio('Esse cadastro está em uso e não pode ser excluído. Você pode desativá-lo ou mudar o que depende dele.', { status: 409 });
      }
      for (const a of r.arquivos || []) await imagens.remover(atual[a.nome]);
      esquecerMenu();
      await auditar(req, 'excluiu', r.singular, atual.id, atual);
      avisarNaProxima(req, `${maiuscula(r.singular)}: cadastro excluído.`);
      res.redirect(base);
    }
  };
}

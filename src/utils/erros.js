/** Erro esperado, com mensagem que pode ser mostrada à pessoa. `campos` aponta os campos do formulário. */
export class ErroNegocio extends Error {
  constructor(mensagem, { status = 422, campos = {} } = {}) {
    super(mensagem);
    this.status = status;
    this.campos = campos;
  }
}

export const naoEncontrado = (mensagem = 'Não encontramos essa página.') => new ErroNegocio(mensagem, { status: 404 });

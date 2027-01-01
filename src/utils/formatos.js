const FUSO = 'America/Sao_Paulo';
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short' });
const diaHora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' });

export const brl = centavos => moeda.format((centavos || 0) / 100);

/** 12990 vira "129,90", para preencher campos de formulário. */
export const reais = centavos => centavos === null || centavos === undefined ? '' : (centavos / 100).toFixed(2).replace('.', ',');

export function data(valor) {
  if (!valor) return '';
  // Colunas DATE chegam como texto "2026-01-31" e não têm fuso.
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor.split('-').reverse().join('/');
  return dia.format(new Date(valor));
}
export const dataHora = valor => valor ? diaHora.format(new Date(valor)) : '';

/** Data do banco (UTC) para <input type="datetime-local"> no horário de Brasília. */
export const paraCampoData = valor => valor ? new Date(new Date(valor).getTime() - 3 * 3600e3).toISOString().slice(0, 16) : '';
export const deCampoData = texto => texto ? new Date(`${texto}:00-03:00`) : null;
export const hojeLocal = (deslocamentoDias = 0) => new Date(Date.now() - 3 * 3600e3 + deslocamentoDias * 864e5).toISOString().slice(0, 10);

export const semAcento = texto => texto.normalize('NFD').replace(/\p{M}/gu, '');
export const slug = texto => semAcento(String(texto)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
export const digitos = texto => String(texto || '').replace(/\D/g, '');

export function telefone(valor) {
  const d = digitos(valor).replace(/^55(?=\d{10,11}$)/, '');
  return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : valor || '';
}
export const cep = valor => valor ? `${valor.slice(0, 5)}-${valor.slice(5)}` : '';

export const STATUS_PEDIDO = {
  aguardando_pagamento: 'Aguardando pagamento',
  pago: 'Pago',
  em_separacao: 'Em separação',
  enviado: 'Enviado',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
  devolvido: 'Devolvido'
};
/** O que o cliente lê em cada etapa. Vale para a página de avisos e para o e-mail. */
export const AVISO_PEDIDO = {
  pago: 'Pagamento confirmado', em_separacao: 'Estamos separando as suas peças', enviado: 'Seu pedido saiu para entrega', entregue: 'Pedido entregue', cancelado: 'Pedido cancelado', devolvido: 'Pedido devolvido'
};
export const FORMAS_PAGAMENTO = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', boleto: 'Boleto', dinheiro: 'Dinheiro' };
/** Nome do campo nas configurações e o dia que aparece no site. */
export const DIAS = [['segunda', 'Segunda-feira'], ['terca', 'Terça-feira'], ['quarta', 'Quarta-feira'], ['quinta', 'Quinta-feira'], ['sexta', 'Sexta-feira'], ['sabado', 'Sábado'], ['domingo', 'Domingo']];
export const ORIGENS = { site: 'Site', whatsapp: 'WhatsApp', loja: 'Loja física' };
export const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

/** Resumo do pedido para a conversa no WhatsApp. */
export function mensagemPedido(p, itens) {
  const endereco = p.rua && `${p.rua}, ${p.numero}${p.complemento ? `, ${p.complemento}` : ''}, ${p.bairro}, ${p.cidade}/${p.uf}, CEP ${cep(p.cep)}`;
  const desconto = p.desconto_cupom + p.desconto_pix + p.desconto_manual;
  return [
    `Olá! Quero falar sobre o pedido ${p.codigo}.`, '',
    'Produtos:', ...itens.map(i => `- ${i.quantidade}x ${i.nome}, tamanho ${i.tamanho}, ${i.cor}: ${brl(i.preco_unitario * i.quantidade)}`), '',
    `Pagamento: ${FORMAS_PAGAMENTO[p.forma_pagamento]} (${STATUS_PEDIDO[p.status].toLowerCase()})`,
    p.frete_servico && `Envio: ${p.frete_servico}${p.frete_prazo ? `, ${p.frete_prazo}` : ''}`,
    endereco && `Entrega: ${endereco}`,
    desconto > 0 && `Desconto: ${brl(desconto)}`,
    `Frete: ${p.frete ? brl(p.frete) : 'grátis'}`,
    `Total com frete: ${brl(p.total)}`
  ].filter(l => l || l === '').join('\n');
}

/** Tabela de medidas escrita pelo admin: uma linha por tamanho, colunas separadas por "|". */
export function tabelaMedidas(texto) {
  const linhas = String(texto || '').split('\n').map(l => l.split('|').map(c => c.trim())).filter(l => l.some(Boolean));
  return linhas.length > 1 ? { cabecalho: linhas[0], linhas: linhas.slice(1) } : null;
}

/** Texto das políticas em blocos: "## " vira título, "- " vira lista, o resto vira parágrafo. A view escapa tudo. */
export function blocosTexto(texto) {
  return String(texto || '').replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).flatMap(bloco => {
    if (bloco.startsWith('## ')) {
      const [titulo, ...resto] = bloco.split('\n');
      return [{ tipo: 'titulo', texto: titulo.slice(3) }, ...blocosTexto(resto.join('\n'))];
    }
    const linhas = bloco.split('\n');
    return linhas.every(l => l.startsWith('- ')) ? { tipo: 'lista', itens: linhas.map(l => l.slice(2)) } : { tipo: 'paragrafo', texto: bloco };
  });
}

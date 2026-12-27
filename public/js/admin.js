const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const brl = centavos => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const criar = (tag, attrs = {}, texto) => { const e = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (texto !== undefined) e.textContent = texto; return e; };

// Menu lateral no celular
const botaoMenu = $('[data-abre-menu]');
if (botaoMenu) {
  const alternar = abrir => { document.body.classList.toggle('menu-aberto', abrir); botaoMenu.setAttribute('aria-expanded', String(abrir)); };
  botaoMenu.addEventListener('click', () => alternar(!document.body.classList.contains('menu-aberto')));
  document.addEventListener('click', e => { if (!e.target.closest('.lateral,[data-abre-menu]')) alternar(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-aberto')) { alternar(false); botaoMenu.focus(); } });
}

// Fotos grandes são reduzidas aqui mesmo antes do envio: sobe mais rápido e cabe no limite da hospedagem (4,5 MB por envio).
const ENVIO_MAXIMO = 4 * 1024 * 1024;
const gravarTela = (tela, tipo, qualidade) => new Promise(ok => tela.toBlob(ok, tipo, qualidade));
async function reduzir(arquivo, lado, qualidade) {
  const endereco = URL.createObjectURL(arquivo), foto = new Image();
  try {
    foto.src = endereco;
    await foto.decode();
    const escala = Math.min(1, lado / Math.max(foto.naturalWidth, foto.naturalHeight));
    const tela = Object.assign(document.createElement('canvas'), { width: Math.round(foto.naturalWidth * escala), height: Math.round(foto.naturalHeight * escala) });
    const pincel = tela.getContext('2d');
    pincel.drawImage(foto, 0, 0, tela.width, tela.height);
    let menor = await gravarTela(tela, 'image/webp', qualidade);
    if (menor?.type !== 'image/webp') {
      // O Safari não grava WebP. Em JPG não existe transparência, então o fundo fica branco.
      Object.assign(pincel, { globalCompositeOperation: 'destination-over', fillStyle: '#fff' });
      pincel.fillRect(0, 0, tela.width, tela.height);
      menor = await gravarTela(tela, 'image/jpeg', qualidade);
    }
    return menor && menor.size < arquivo.size ? new File([menor], `foto.${menor.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: menor.type }) : arquivo;
  } finally { URL.revokeObjectURL(endereco); }
}
document.addEventListener('submit', async e => {
  const form = e.target;
  if (form.enctype !== 'multipart/form-data' || form.dataset.fotos === 'prontas') return;
  const campos = $$('input[type=file]', form).filter(c => c.files.length), total = () => campos.flatMap(c => [...c.files]).reduce((s, f) => s + f.size, 0);
  if (total() <= ENVIO_MAXIMO) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (form.dataset.fotos === 'preparando') return;
  form.dataset.fotos = 'preparando';
  const aviso = $('[data-preparo]', form) || form.appendChild(criar('p', { role: 'status', 'data-preparo': '' }));
  aviso.textContent = 'Preparando as fotos…';
  const originais = campos.map(c => [...c.files]);
  // Começa quase sem perda. Só aperta mais se o conjunto ainda não couber.
  for (const [lado, qualidade] of [[2000, 0.9], [2000, 0.8], [1600, 0.75], [1400, 0.6]]) {
    for (const [i, c] of campos.entries()) {
      const pacote = new DataTransfer();
      for (const f of originais[i]) pacote.items.add(await reduzir(f, lado, qualidade).catch(() => f));
      c.files = pacote.files;
    }
    if (total() <= ENVIO_MAXIMO) break;
  }
  form.dataset.fotos = '';
  if (total() > ENVIO_MAXIMO) return void (aviso.textContent = 'Não deu para reduzir as fotos. Envie menos fotos por vez ou salve como JPG.');
  aviso.textContent = 'Enviando…';
  form.dataset.fotos = 'prontas';
  (form.requestSubmit || form.submit).call(form, e.submitter);
  form.dataset.fotos = '';
}, true);
addEventListener('pageshow', () => $$('[data-preparo]').forEach(p => p.replaceChildren()));

// Confirmação antes do que não se desfaz, e trava contra clique duplo.
document.addEventListener('submit', e => {
  const form = e.target;
  if (form.method === 'get' || form.method === 'dialog') return;
  if (form.dataset.enviando || (form.dataset.confirmar && !confirm(form.dataset.confirmar))) return e.preventDefault();
  form.dataset.enviando = '1';
});
addEventListener('pageshow', () => $$('[data-enviando]').forEach(f => delete f.dataset.enviando));

$$('[data-envia-ao-mudar]').forEach(f => f.addEventListener('change', () => f.requestSubmit()));
$('[data-voltar]')?.addEventListener('click', () => history.back());
$('[data-imprimir]')?.addEventListener('click', () => print());

$$('[data-copiar]').forEach(b => b.addEventListener('click', async () => {
  const rotulo = $('span', b);
  try { await navigator.clipboard.writeText(b.dataset.copiar); rotulo.textContent = 'Copiado'; } catch { rotulo.textContent = 'Copie à mão'; }
  setTimeout(() => { rotulo.textContent = 'Copiar'; }, 1800);
}));

// Novidades: abrir a conversa já marca a pessoa como atendida.
$$('[data-conversa]').forEach(form => $('a', form).addEventListener('click', async () => {
  const r = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)), credentials: 'same-origin' }).catch(() => null);
  if (r?.ok) $('[data-situacao]', form.closest('tr')).textContent = 'Aberta agora';
}));

// Produto: a subcategoria acompanha a categoria.
const categoria = $('#c-categoria_id'), sub = $('#c-subcategoria_id');
if (sub) {
  const todas = $$('option', sub);
  const filtrar = () => {
    const escolhida = sub.value;
    sub.replaceChildren(...todas.filter(o => !o.value || o.dataset.pai === categoria.value));
    sub.value = $$('option', sub).some(o => o.value === escolhida) ? escolhida : '';
  };
  categoria.addEventListener('change', filtrar);
  filtrar();
}

// Estoque
const janela = $('#movimentar');
if (janela) {
  const form = $('form', janela), dica = $('#c-quantidade-info', janela);
  let saldo = 0;
  const explicar = () => {
    const n = Number(form.quantidade.value) || 0;
    dica.textContent = { entrada: `O saldo vai de ${saldo} para ${saldo + n}.`, saida: n > saldo ? `Só há ${saldo} em estoque.` : `O saldo vai de ${saldo} para ${saldo - n}.`, ajuste: `O sistema mostra ${saldo}. Informe quantas peças você contou.` }[form.tipo.value];
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-movimentar]');
    if (b) {
      form.reset();
      form.variacao_id.value = b.dataset.movimentar;
      saldo = Number(b.dataset.saldo);
      $('[data-mov-nome]', janela).textContent = b.dataset.nome;
      explicar();
      janela.showModal();
    }
    if (e.target.closest('[data-fechar]') || e.target === janela) janela.close();
  });
  form.addEventListener('input', explicar);
}

// Pedido: mostra só o que interessa ao status escolhido.
const formStatus = $('[data-status]');
if (formStatus) {
  const ajustar = () => $$('[data-se]', formStatus).forEach(el => { el.hidden = el.dataset.se !== formStatus.status.value; });
  formStatus.status.addEventListener('change', ajustar);
  ajustar();
}

// Venda manual. Os valores daqui são só para conferência: o servidor calcula tudo de novo.
const venda = $('[data-venda]');
if (venda) {
  const linhas = $('[data-linhas]'), achados = $('[data-achados]'), info = $('[data-busca-info]'), busca = $('[data-busca-variacao]');
  const centavos = campo => campo ? Math.round(Number(campo.value.replace(/\./g, '').replace(',', '.')) * 100) || 0 : 0;
  const somar = () => {
    const produtos = $$('tr', linhas).reduce((s, l) => s + Number(l.dataset.preco) * (Number($('input[type=number]', l).value) || 0), 0);
    $('[data-total]').textContent = brl(Math.max(produtos - centavos(venda.desconto), 0) + centavos(venda.frete));
  };
  const adicionar = v => {
    const existente = $(`tr[data-id="${Number(v.id)}"]`, linhas);
    if (existente) {
      const campo = $('input[type=number]', existente);
      campo.value = Math.min(Number(campo.value) + 1, Number(campo.max));
      return somar();
    }
    const tr = criar('tr', { 'data-id': v.id, 'data-preco': v.preco });
    const qtd = criar('td');
    qtd.append(criar('input', { type: 'hidden', name: 'variacao', value: v.id }), criar('input', { type: 'number', name: 'quantidade', min: 1, max: v.estoque, value: v.quantidade || 1, class: 'curto', 'aria-label': `Quantidade de ${v.texto}` }));
    const tirar = criar('button', { type: 'button', class: 'so-icone perigo', 'aria-label': `Remover ${v.texto}` }, '×');
    tirar.addEventListener('click', () => { tr.remove(); somar(); });
    const fim = criar('td', { class: 'acoes' });
    fim.append(tirar);
    tr.append(criar('td', {}, v.texto), criar('td', { class: 'num' }, brl(v.preco)), qtd, fim);
    linhas.append(tr);
    somar();
  };
  JSON.parse(linhas.dataset.iniciais).forEach(adicionar);
  let espera, pedido;
  busca.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(async () => {
      pedido?.abort();
      achados.replaceChildren();
      if (busca.value.trim().length < 2) { info.textContent = 'Só aparecem peças com estoque.'; return; }
      pedido = new AbortController();
      try {
        const r = await fetch(`/admin/pedidos/variacoes?q=${encodeURIComponent(busca.value)}`, { signal: pedido.signal, headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error();
        const lista = await r.json();
        info.textContent = lista.length ? `${lista.length} encontradas. Toque para adicionar.` : 'Nada encontrado com estoque.';
        achados.replaceChildren(...lista.map(v => {
          const li = criar('li'), b = criar('button', { type: 'button' });
          b.append(criar('span', {}, v.texto), criar('span', {}, `${v.estoque} un., ${brl(v.preco)}`));
          b.addEventListener('click', () => adicionar(v));
          li.append(b);
          return li;
        }));
      } catch (erro) { if (erro.name !== 'AbortError') info.textContent = 'Não foi possível buscar. Tente de novo.'; }
    }, 250);
  });
  busca.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  venda.addEventListener('input', somar);
  venda.addEventListener('submit', e => { if (!linhas.children.length) { e.preventDefault(); delete venda.dataset.enviando; info.textContent = 'Adicione pelo menos um produto.'; busca.focus(); } });
}

// Gráfico de barras das vendas
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, texto) => { const e = document.createElementNS(SVG, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (texto !== undefined) e.textContent = texto; return e; };
/** Próximo valor "redondo" para o topo do eixo. */
const redondo = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= v); };
$$('[data-grafico]').forEach(area => {
  const pontos = JSON.parse(area.dataset.grafico);
  const curto = c => c >= 100000 ? `R$ ${(c / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${(c / 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
  const desenhar = () => {
    const L = area.clientWidth, A = 240, esq = 66, base = A - 26, topo = 12;
    const maximo = redondo(Math.max(...pontos.map(p => p.total), 10000)), y = v => base - (base - topo) * v / maximo;
    const passo = (L - esq) / pontos.length, larg = Math.max(Math.min(passo - 2, 24), 1);
    const s = svg('svg', { width: L, height: A });
    [0, .5, 1].forEach(f => {
      s.append(svg('line', { x1: esq, x2: L, y1: y(maximo * f), y2: y(maximo * f), class: f ? '' : 'base' }));
      s.append(svg('text', { x: esq - 10, y: y(maximo * f) + 4, 'text-anchor': 'end' }, curto(maximo * f)));
    });
    const larguraRotulo = Math.max(...pontos.map(p => p.nome.length)) * 7 + 14, cada = Math.ceil(larguraRotulo / passo);
    const dica = criar('div', { class: 'dica-grafico', hidden: '' });
    pontos.forEach((p, i) => {
      const x = esq + passo * i, g = svg('g', {}), h = base - y(p.total), r = Math.min(4, larg / 2, h), cx = x + (passo - larg) / 2;
      if (p.total) g.append(svg('path', { class: 'coluna', d: `M${cx},${base}v${-(h - r)}q0,${-r} ${r},${-r}h${larg - 2 * r}q${r},0 ${r},${r}v${h - r}z` }));
      g.append(svg('rect', { class: 'zona', x, y: topo, width: passo, height: base - topo }));
      if (i % cada === 0 && x + passo / 2 + larguraRotulo / 2 <= L + 14) s.append(svg('text', { x: x + passo / 2, y: A - 6, 'text-anchor': 'middle' }, p.nome));
      g.addEventListener('pointerenter', () => {
        dica.replaceChildren(criar('strong', {}, brl(p.total)), document.createTextNode(`${p.nome}, ${p.pedidos} ${p.pedidos === 1 ? 'pedido' : 'pedidos'}`));
        dica.hidden = false;
        dica.style.left = `${Math.min(Math.max(x + passo / 2 - dica.offsetWidth / 2, 0), L - dica.offsetWidth)}px`;
      });
      s.append(g);
    });
    area.addEventListener('pointerleave', () => { dica.hidden = true; });
    area.replaceChildren(s, dica);
  };
  let largura = 0;
  new ResizeObserver(() => { if (area.clientWidth !== largura) { largura = area.clientWidth; desenhar(); } }).observe(area);
});

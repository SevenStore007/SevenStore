const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Envia o formulário sem sair da página. O servidor valida tudo de novo. */
const enviar = (form, aceitar, extra = {}) => {
  const dados = new URLSearchParams(new FormData(form));
  Object.entries(extra).forEach(([k, v]) => dados.set(k, v));
  return fetch(form.action, { method: 'POST', headers: { Accept: aceitar }, body: dados, credentials: 'same-origin' });
};

// Menu Produtos: fecha ao clicar fora ou com Esc.
const menu = $('[data-menu]');
document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); }
});

// Confirmação antes de gastar pontos.
document.addEventListener('submit', e => { if (e.target.dataset.confirmar && !confirm(e.target.dataset.confirmar)) e.preventDefault(); });

// Botões − e +
document.addEventListener('click', e => {
  const b = e.target.closest('[data-passo]');
  if (!b) return;
  const campo = $('input[name=quantidade]', b.parentElement);
  const max = Number(campo.dataset.max) || 20;
  const novo = Math.min(Math.max((parseInt(campo.value, 10) || 1) + Number(b.dataset.passo), 1), max);
  if (String(novo) === campo.value) return;
  campo.value = novo;
  campo.dispatchEvent(new Event('change', { bubbles: true }));
});

// Formulários que se enviam ao mudar (quantidade e meio de envio no carrinho).
$$('[data-auto]').forEach(form => {
  let espera;
  form.addEventListener('change', () => { clearTimeout(espera); espera = setTimeout(() => form.requestSubmit(), 450); });
});

// Faixas que rolam na horizontal: o dedo já arrasta; aqui o mouse passa a arrastar também.
const seletorFaixas = '[data-arrastar],.atalhos,.colecoes ul,.pilulas,.abas,.trilho';
const suave = calmo ? 'auto' : 'smooth';
document.addEventListener('pointerdown', e => {
  const faixa = e.pointerType === 'mouse' && e.button === 0 && e.target.closest(seletorFaixas);
  if (!faixa || faixa.scrollWidth <= faixa.clientWidth) return;
  const x0 = e.clientX, inicio = faixa.scrollLeft;
  let moveu = false;
  const mover = m => {
    if (!moveu && Math.abs(m.clientX - x0) < 6) return;
    moveu = true;
    faixa.classList.add('arrastando');
    faixa.scrollLeft = inicio - (m.clientX - x0);
  };
  const soltar = () => {
    removeEventListener('pointermove', mover);
    if (!moveu) return;
    // O clique que vem logo depois de arrastar não abre o link.
    addEventListener('click', c => { c.preventDefault(); c.stopPropagation(); }, { capture: true, once: true });
    setTimeout(() => faixa.classList.remove('arrastando'));
  };
  addEventListener('pointermove', mover);
  addEventListener('pointerup', soltar, { once: true });
});
document.addEventListener('dragstart', e => { if (e.target.closest(seletorFaixas)) e.preventDefault(); });
// O item da página atual fica à vista na barra do topo.
const aqui = $('.atalhos [aria-current]');
if (aqui) aqui.parentElement.scrollLeft = aqui.offsetLeft - aqui.parentElement.offsetLeft - 20;

// Celular: o topo sai ao descer a página e volta ao subir, para sobrar espaço para os produtos.
const topo = $('.topo');
let ultimoY = scrollY;
addEventListener('scroll', () => {
  const y = scrollY, menuAberto = menu.open || topo.contains(document.activeElement);
  if (Math.abs(y - ultimoY) < 8) return;
  topo.classList.toggle('recolhido', y > ultimoY && y > 240 && !menuAberto);
  ultimoY = y;
}, { passive: true });

// Carrossel da página inicial
const carrossel = $('[data-carrossel]');
if (carrossel) {
  const faixa = $('.slides', carrossel), slides = $$('.slide', faixa), pontos = $$('[data-slide]', carrossel);
  const posicao = n => slides[n].offsetLeft - (faixa.clientWidth - slides[n].offsetWidth) / 2;
  let atual = 0, pausado = false;
  const mostrar = n => faixa.scrollTo({ left: posicao((n + slides.length) % slides.length), behavior: suave });
  faixa.addEventListener('scroll', () => {
    const meio = faixa.scrollLeft + faixa.clientWidth / 2;
    const perto = slides.reduce((m, s, i) => Math.abs(s.offsetLeft + s.offsetWidth / 2 - meio) < Math.abs(slides[m].offsetLeft + slides[m].offsetWidth / 2 - meio) ? i : m, 0);
    if (perto === atual) return;
    atual = perto;
    pontos.forEach((p, i) => i === atual ? p.setAttribute('aria-current', 'true') : p.removeAttribute('aria-current'));
  }, { passive: true });
  carrossel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) mostrar(b.dataset.mover ? atual + Number(b.dataset.mover) : Number(b.dataset.slide));
  });
  ['pointerenter', 'focusin', 'touchstart'].forEach(ev => carrossel.addEventListener(ev, () => { pausado = true; }, { passive: true }));
  ['pointerleave', 'focusout', 'touchend'].forEach(ev => carrossel.addEventListener(ev, () => { pausado = false; }));
  if (slides.length > 1 && !calmo) setInterval(() => { if (!pausado && !document.hidden && scrollY < innerHeight) mostrar(atual + 1); }, 5500);
}

// Listagem: filtros e ordenação trocam os resultados sem recarregar a página inteira.
const larguraCurta = matchMedia('(max-width: 860px)');
const recolherFiltro = () => { const f = $('[data-filtro]'); if (f && larguraCurta.matches) f.open = false; };
recolherFiltro();
let consulta;
async function carregarLista(url, { historico = true } = {}) {
  consulta?.abort();
  consulta = new AbortController();
  const antigo = $('[data-catalogo]'), aberto = $('[data-filtro]').open;
  antigo.classList.add('carregando');
  try {
    const r = await fetch(url, { signal: consulta.signal, headers: { Accept: 'text/html' } });
    if (!r.ok) throw new Error();
    const novo = $('[data-catalogo]', new DOMParser().parseFromString(await r.text(), 'text/html'));
    $('[data-filtro]', novo).open = aberto;
    antigo.replaceWith(novo);
    if (historico) history.pushState(null, '', url);
  } catch (erro) {
    if (erro.name !== 'AbortError') location.href = url;
  }
}
const urlDoForm = form => {
  const p = new URLSearchParams([...new FormData(form)].filter(([, v]) => v !== ''));
  return `${form.action}?${p}`;
};
if ($('[data-catalogo]')) {
  document.addEventListener('change', e => {
    const form = e.target.closest('[data-filtro] form, [data-ordem]');
    // O preço espera o botão Aplicar.
    if (form && !['min', 'max'].includes(e.target.name)) {
      const foco = e.target.name && e.target.value ? `[name="${e.target.name}"][value="${CSS.escape(e.target.value)}"]` : null;
      carregarLista(urlDoForm(form)).then(() => foco && $(foco)?.focus({ preventScroll: true }));
    }
  });
  document.addEventListener('submit', e => {
    const form = e.target.closest('[data-filtro] form');
    if (form) { e.preventDefault(); carregarLista(urlDoForm(form)); }
  });
  addEventListener('popstate', () => carregarLista(location.href, { historico: false }));
}

// Página de produto
const compra = $('[data-compra]');
if (compra) {
  const variacoes = JSON.parse(compra.dataset.variacoes);
  const estoque = $('[data-estoque]'), resposta = $('[data-resposta]'), linkZap = $('[data-link-zap]'), quantidade = compra.elements.quantidade || { value: 1, dataset: {} };
  const acoes = $('[data-acoes-compra]'), meAvise = $('[data-me-avise]');
  const valor = nome => Number(new FormData(compra).get(nome)) || null;
  const rotulo = nome => $(`[name=${nome}]:checked + span`, compra)?.textContent.trim();
  const escolhida = () => variacoes.find(v => v.t === valor('tamanho_id') && v.c === valor('cor_id'));

  const atualizar = () => {
    const t = valor('tamanho_id'), c = valor('cor_id');
    // Riscado: combinação sem estoque com a outra escolha já feita.
    $$('[name=tamanho_id]', compra).forEach(i => i.closest('label')?.classList.toggle('sem', !variacoes.some(v => v.t === Number(i.value) && (!c || v.c === c) && v.tem)));
    $$('[type=radio][name=cor_id]', compra).forEach(i => i.closest('label').classList.toggle('sem', !variacoes.some(v => v.c === Number(i.value) && (!t || v.t === t) && v.tem)));
    const v = escolhida();
    if (t && c) {
      const falta = !v?.tem;
      // Sem a combinação: sai o botão de comprar e entra o "me avise".
      if (acoes) { acoes.hidden = falta; meAvise.hidden = !falta; document.body.classList.toggle('sem-peca', falta); }
      meAvise.querySelector('[name=variacao_id]').value = falta && v ? v.id : '';
      $('[data-me-avise-peca]').textContent = falta && v ? `Você será avisado sobre: tamanho ${rotulo('tamanho_id') || 'único'}, ${rotulo('cor_id') || $('.cor-unica b')?.textContent || ''}.` : '';
      estoque.classList.toggle('falta', falta);
      estoque.textContent = falta ? 'Essa combinação está fora de estoque.' : v.n === undefined ? '' : v.n === 1 ? '1 unidade disponível' : `${v.n} unidades disponíveis`;
      $$('button[name=acao]').filter(b => b.form === compra).forEach(b => { b.disabled = falta; });
      if (v?.n) { quantidade.dataset.max = Math.min(v.n, 20); if (Number(quantidade.value) > v.n) quantidade.value = v.n; }
    }
    if (compra.dataset.zap && linkZap) {
      const partes = [rotulo('tamanho_id') && `tamanho ${rotulo('tamanho_id')}`, rotulo('cor_id'), `${quantidade.value} un.`].filter(Boolean).join(', ');
      linkZap.href = `${compra.dataset.zap}?text=${encodeURIComponent(`Quero comprar: ${compra.dataset.nome}, ${partes}\n${compra.dataset.url}`)}`;
    }
  };
  compra.addEventListener('change', e => {
    resposta.textContent = '';
    atualizar();
    // Mostra a primeira foto da cor escolhida, se a loja marcou as fotos por cor.
    if (e.target.name === 'cor_id') irPara(links.findIndex(a => a.dataset.cor === e.target.value));
  });
  compra.addEventListener('submit', async e => {
    if (e.submitter?.value === 'comprar') return;
    e.preventDefault();
    try {
      const d = await (await enviar(compra, 'application/json')).json();
      resposta.textContent = d.texto || d.erro;
      if (d.ok) {
        $('[data-qtd-carrinho]').textContent = d.total;
        const a = Object.assign(document.createElement('a'), { href: '/carrinho', textContent: 'Ver carrinho' });
        resposta.append(' ', a);
      }
    } catch { resposta.textContent = 'Sem conexão. Tente de novo.'; }
  });
  atualizar();
  // Veio do botão "Me avise" da lista: abre o formulário.
  if (location.hash === '#me-avise' && !meAvise.hidden) $('details', meAvise).open = true;

  const frete = $('[data-frete]'), opcoes = $('[data-opcoes-frete]');
  frete.addEventListener('submit', async e => {
    e.preventDefault();
    opcoes.textContent = 'Calculando…';
    try {
      const r = await enviar(frete, 'text/html', { quantidade: quantidade.value });
      if (r.ok) opcoes.innerHTML = await r.text();
      else opcoes.textContent = r.status === 429 ? 'Muitas consultas seguidas. Espere um minuto.' : 'Confira o CEP: são 8 números.';
    } catch { opcoes.textContent = 'Sem conexão. Tente de novo.'; }
  });

  // Galeria e ampliação
  const fotos = $('[data-fotos]'), minis = $$('[data-mini]'), links = $$('[data-zoom]'), dialogo = $('[data-dialogo]');
  let foto = 0;
  const irPara = n => { if (n >= 0) { marcar(n); fotos.scrollTo({ left: n * fotos.clientWidth, behavior: calmo ? 'auto' : 'smooth' }); } };
  const marcar = n => { foto = n; minis.forEach((m, i) => i === n ? m.setAttribute('aria-current', 'true') : m.removeAttribute('aria-current')); };
  minis.forEach((m, i) => m.addEventListener('click', () => irPara(i)));
  let parada;
  fotos.addEventListener('scroll', () => { clearTimeout(parada); parada = setTimeout(() => marcar(Math.round(fotos.scrollLeft / fotos.clientWidth)), 90); });
  if (dialogo) {
    const img = $('img', dialogo);
    const ampliar = n => { foto = (n + links.length) % links.length; img.src = links[foto].href; img.alt = $('img', links[foto]).alt; };
    links.forEach((a, i) => a.addEventListener('click', e => { e.preventDefault(); ampliar(i); dialogo.showModal(); }));
    dialogo.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b?.dataset.zoomMover) ampliar(foto + Number(b.dataset.zoomMover));
      else if (e.target !== img) dialogo.close();
    });
    dialogo.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') ampliar(foto - 1); if (e.key === 'ArrowRight') ampliar(foto + 1); });
    dialogo.addEventListener('close', () => { fotos.scrollTo({ left: foto * fotos.clientWidth }); marcar(foto); });
  }
}

// Celular: quando o botão Comprar sai da tela, uma barra com preço e botão aparece embaixo.
const barra = $('[data-barra-compra]');
if (barra) new IntersectionObserver(([e]) => {
  // A margem enorme embaixo faz contar só o que já passou para cima.
  barra.hidden = e.isIntersecting;
  document.body.classList.toggle('com-barra', !e.isIntersecting);
}, { rootMargin: `-${topo.offsetHeight}px 0px 99999px` }).observe($('.linha-compra'));
$$('[data-trilho]').forEach(s => s.addEventListener('click', e => {
  const b = e.target.closest('[data-rolar]');
  if (b) $('.trilho', s).scrollBy({ left: Number(b.dataset.rolar) * $('.trilho', s).clientWidth * 0.8, behavior: calmo ? 'auto' : 'smooth' });
}));

// Checkout: CEP, envio e forma de pagamento recalculam frete e total no servidor.
const checkout = $('[data-checkout]');
if (checkout) {
  // Quem não entrou na conta é avisado uma vez por visita.
  const avisoConta = $('[data-aviso-conta]');
  if (avisoConta && !sessionStorage.getItem('aviso-conta')) avisoConta.showModal();
  avisoConta?.addEventListener('close', () => sessionStorage.setItem('aviso-conta', '1'));
  let vez = 0;
  checkout.addEventListener('change', async e => {
    if (!['cep', 'frete', 'forma'].includes(e.target.name)) return;
    const esta = ++vez, foco = e.target.name === 'frete' ? e.target.value : null;
    const resumo = $('[data-parte=resumo]', checkout);
    resumo.setAttribute('aria-busy', 'true');
    const botao = $('[value=confirmar]', resumo);
    if (botao) botao.disabled = true;
    try {
      const doc = new DOMParser().parseFromString(await (await enviar(checkout, 'text/html', { acao: 'atualizar' })).text(), 'text/html');
      if (esta !== vez) return;
      for (const parte of ['fretes', 'resumo']) {
        const novo = $(`[data-parte=${parte}]`, doc);
        if (!novo) return location.reload();
        $(`[data-parte=${parte}]`, checkout).replaceWith(novo);
      }
      if (foco) $(`[name=frete][value="${CSS.escape(foco)}"]`, checkout)?.focus();
    } catch { location.reload(); }
  });
  checkout.addEventListener('submit', e => {
    if (e.submitter?.value === 'confirmar') setTimeout(() => { e.submitter.disabled = true; e.submitter.textContent = 'Enviando…'; });
  });
}

// Pedido: copia o Pix e atualiza a página quando o pagamento é confirmado.
$$('[data-copiar]').forEach(b => b.addEventListener('click', async () => {
  const campo = $(b.dataset.copiar);
  try { await navigator.clipboard.writeText(campo.value); } catch { campo.select(); document.execCommand('copy'); }
  $('span', b).textContent = 'Copiado';
}));
const acompanhar = $('[data-acompanhar]');
if (acompanhar) setInterval(async () => {
  if (document.hidden) return;
  try {
    const { status } = await (await fetch(acompanhar.dataset.acompanhar, { headers: { Accept: 'application/json' } })).json();
    if (status && status !== acompanhar.dataset.status) location.reload();
  } catch { /* tenta de novo na próxima volta */ }
}, 6000);

// Novidades no rodapé
const novidades = $('[data-novidades]');
novidades?.addEventListener('submit', async e => {
  e.preventDefault();
  const saida = $('.resposta', novidades);
  try {
    const d = await (await enviar(novidades, 'application/json')).json();
    saida.textContent = d.texto || d.erro;
    if (d.tipo === 'ok') novidades.reset();
  } catch { saida.textContent = 'Sem conexão. Tente de novo.'; }
});

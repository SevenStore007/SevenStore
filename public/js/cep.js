// O CEP preenche rua, bairro, cidade e UF. O que vem dos Correios fica travado: para mudar, muda-se o CEP.
// O que o CEP não informa (cidade com CEP único, por exemplo) continua aberto para digitar.
const CAMPOS_CEP = ['rua', 'bairro', 'cidade', 'uf'];
const travar = (campo, sim) => {
  // Em <select> não existe "somente leitura": as outras opções ficam desativadas.
  if (campo.tagName === 'SELECT') [...campo.options].forEach(o => { o.disabled = sim && o.value !== campo.value; });
  else campo.readOnly = sim;
  campo.classList.toggle('travado', sim);
};

let consultaCep = 0;
async function preencherPeloCep(campoCep, { aoAbrir = false } = {}) {
  const form = campoCep.form, cep = campoCep.value.replace(/\D/g, ''), esta = ++consultaCep;
  const campos = CAMPOS_CEP.map(n => form.elements[n]), recado = form.querySelector('[data-cep-recado]');
  if (!aoAbrir) campos.forEach(c => { travar(c, false); c.value = ''; });
  if (cep.length !== 8) { recado.textContent = ''; return; }
  recado.textContent = 'Buscando o endereço…';
  let d = null;
  try {
    const r = await fetch(`/cep/${cep}`);
    if (r.ok) d = await r.json();
  } catch { /* sem conexão: a pessoa preenche */ }
  if (esta !== consultaCep) return;
  if (!d) { recado.textContent = aoAbrir ? '' : 'Não achamos esse CEP. Confira os números ou preencha o endereço.'; return; }
  campos.forEach(c => { if (d[c.name]) { c.value = d[c.name]; travar(c, true); } });
  recado.textContent = d.rua ? 'Endereço preenchido pelo CEP. Para mudar, troque o CEP.' : 'Esse CEP vale para a cidade toda. Preencha a rua e o bairro.';
  if (!aoAbrir) form.elements[d.rua ? 'numero' : 'rua'].focus();
}

document.addEventListener('input', e => {
  if (e.target.name !== 'cep') return;
  const antes = e.target.dataset.digitos, d = e.target.value.replace(/\D/g, '').slice(0, 8);
  e.target.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
  if (!e.target.matches('[data-cep]') || d === antes) return;
  e.target.dataset.digitos = d;
  // Só busca com o CEP completo; ao apagar um número, o endereço antigo sai.
  if (d.length === 8 || antes?.length === 8) preencherPeloCep(e.target);
});
document.querySelectorAll('[data-cep]').forEach(c => {
  c.dataset.digitos = c.value.replace(/\D/g, '');
  if (c.dataset.digitos.length === 8) preencherPeloCep(c, { aoAbrir: true });
});

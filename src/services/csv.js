/** Planilhas executam células que começam com estes sinais. O apóstrofo faz o conteúdo ser lido como texto. */
const celula = v => {
  let t = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(,\d+)?$/.test(t)) t = `'${t}`;
  return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};

/** CSV com ponto e vírgula e BOM, como o Excel em português espera. */
export const csv = (colunas, linhas) => '\uFEFF' + [Object.values(colunas), ...linhas.map(l => Object.keys(colunas).map(c => l[c]))]
  .map(l => l.map(celula).join(';')).join('\r\n') + '\r\n';

export function enviarCsv(res, nome, colunas, linhas) {
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nome}.csv"`, 'Cache-Control': 'no-store' });
  res.send(csv(colunas, linhas));
}

// Lê a tabela "Itens" do dados.md de um pacote de itens. Só entende o formato combinado; qualquer linha fora dele vira erro.
const MES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };

/** "a partir de R$ 20,88, conferido em 16/dez/2026" -> { valor, from, note, data: "2026-12-16" } (null se fora do formato) */
export function parsePreco(t) {
  const m = String(t).trim().match(/^(a partir de\s+)?R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})(?:\s+(no Pix))?,\s*conferido em\s+(\d{1,2})\/([a-zç]{3})\/(\d{4})$/i);
  if (!m || !MES[m[5].toLowerCase()]) return null;
  const valor = Number(m[2].replace(/\./g, "").replace(",", "."));
  const data = `${m[6]}-${String(MES[m[5].toLowerCase()]).padStart(2, "0")}-${m[4].padStart(2, "0")}`;
  if (!(valor > 0) || Number.isNaN(Date.parse(data))) return null;
  return { valor, from: !!m[1], note: m[3] ? "no Pix" : null, data };
}

export function parsePacote(md) {
  const items = [], errors = [];
  for (const line of String(md).split(/\r?\n/)) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const c = line.split("|").slice(1, -1).map((x) => x.trim());
    const n = Number(c[0]);
    if (c.length !== 7) { errors.push(`linha ${n}: esperava 7 colunas, achei ${c.length}`); continue; }
    const preco = parsePreco(c[4]);
    if (!preco) { errors.push(`item ${n}: preço fora do formato (${c[4]})`); continue; }
    const midia = {};
    for (const m of c[6].matchAll(/(capa\s+)?`([^`]+)`/g)) {
      const role = /\.mp4$/i.test(m[2]) ? "video" : m[1] ? "poster" : "image";
      midia[role] = m[2];
    }
    items.push({ n, nome: c[1], loja: c[2], categoria: c[3], preco, link: c[5], midia });
  }
  if (items.length === 0 && errors.length === 0) errors.push("nenhum item encontrado na tabela");
  return { items, errors };
}

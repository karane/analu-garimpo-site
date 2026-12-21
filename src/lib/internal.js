// Campos INTERNOS do produto: só aparecem no painel. Nunca são lidos pela página pública.
// Todos opcionais; desconhecido = vazio (null).
export const CATEGORIES = ["Casa", "Skincare", "Maquiagem", "Cabelo", "Moda"];
export const OFFICIAL = { sim: "Sim", nao: "Não", nao_verificado: "Não verificado" };
export const PRIORITY = { alta: "Alta", media: "Média", baixa: "Baixa" };

export const INTERNAL_COLS = [
  "i_category", "i_seller", "i_official", "i_orig_url",
  "i_rating", "i_rating_count", "i_sales", "i_price", "i_comm_pct", "i_comm_est", "i_checked_at",
  "i_viral", "i_viral_source", "i_notes", "i_priority",
];

export const INTERNAL_MIGRATIONS = INTERNAL_COLS.map((c) => {
  const type = ["i_rating", "i_price", "i_comm_pct", "i_comm_est"].includes(c)
    ? "REAL" : c === "i_rating_count" ? "INTEGER" : "TEXT";
  return `ALTER TABLE products ADD COLUMN ${c} ${type}`;
});

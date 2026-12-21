// Importação em lote de materiais do Brand DNA (ex.: pasta organizada pelo Claude do navegador / pela diretoria).
// Tudo entra como RASCUNHO com autor "importacao:<origem>"; aprovar continua sendo ação humana no painel.
// Itens vindos de pesquisa de terceiros devem ser marcados nível "hipotese". Nada é aprovado nem promovido aqui.
import fs from "node:fs";
import path from "node:path";
import { createItem } from "@/lib/brand";
import { BRAND_KINDS } from "@/lib/brand-defs";

/** manifest = { items: [{ kind, title, body?, url?, source?, rule_level?, file? }] }; baseDir = pasta dos arquivos. */
export async function importManifest(manifest, baseDir, { origin = "manual", dryRun = false } = {}) {
  const out = { ok: 0, errors: [] };
  const items = Array.isArray(manifest?.items) ? manifest.items : [];
  if (!items.length || items.length > 500) return { ok: 0, errors: ["manifesto vazio ou com mais de 500 itens"] };
  const base = path.resolve(baseDir);
  for (const [i, it] of items.entries()) {
    const label = `item ${i + 1} (${String(it?.title ?? "").slice(0, 40)})`;
    try {
      if (!BRAND_KINDS[it.kind]) throw new Error("tipo desconhecido");
      let file = null;
      if (it.file) {
        const p = path.resolve(base, String(it.file));
        if (p !== base && !p.startsWith(base + path.sep)) throw new Error("arquivo fora da pasta do manifesto");
        if (!fs.existsSync(p) || !fs.statSync(p).isFile()) throw new Error("arquivo não encontrado");
        file = fs.readFileSync(p);
      }
      if (dryRun) { if (file) (await import("@/lib/brand-defs")).sniffAsset(file).ok || (() => { throw new Error("arquivo inválido"); })(); out.ok++; continue; }
      await createItem({ kind: it.kind, title: it.title, body: it.body, url: it.url, source: it.source, rule_level: it.rule_level, file }, `importacao:${String(origin).slice(0, 40)}`);
      out.ok++;
    } catch (e) { out.errors.push(`${label}: ${e.message}`); }
  }
  return out;
}

// Uso: node --import ./tests/lib/alias.mjs scripts/brand-import.mjs <pasta-com-manifest.json> [--origem nome] [--simular]
// Importa itens do Brand DNA como RASCUNHO (aprovação continua humana, no painel). Formato: docs/design/brand-dna-importacao.md
import fs from "node:fs"; import path from "node:path";
const dir = process.argv[2];
if (!dir) { console.log("Informe a pasta com manifest.json"); process.exit(1); }
const { importManifest } = await import("@/lib/brand-import");
const origem = process.argv.includes("--origem") ? process.argv[process.argv.indexOf("--origem") + 1] : "manual";
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
const r = await importManifest(manifest, dir, { origin: origem, dryRun: process.argv.includes("--simular") });
console.log(`${process.argv.includes("--simular") ? "SIMULAÇÃO: " : ""}${r.ok} item(ns) ok; ${r.errors.length} erro(s)`);
for (const e of r.errors) console.log(" -", e);
process.exit(r.errors.length ? 1 : 0);

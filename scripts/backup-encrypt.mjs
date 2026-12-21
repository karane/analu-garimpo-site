// Uso: BACKUP_PASSPHRASE=... node scripts/backup-encrypt.mjs encrypt <garimpo-AAAAMMDD-HHMMSS.db> <saida.enc>
//      BACKUP_PASSPHRASE=... node scripts/backup-encrypt.mjs decrypt <entrada.enc> <saida.zip>
// "encrypt" empacota o backup (banco, manifesto e pastas de arquivos) num ZIP e cifra. Para cópia em pen drive/HD externo.
import fs from "node:fs";
import path from "node:path";
import { encryptBuffer, decryptBuffer } from "./backup-crypto.mjs";
import { makeZip } from "../src/lib/zip.js";
const [cmd, a, b] = process.argv.slice(2); const pass = process.env.BACKUP_PASSPHRASE;
try {
  if (cmd === "encrypt") {
    if (!/garimpo-\d{8}-\d{6}\.db$/.test(a) || !fs.existsSync(a) || !fs.existsSync(a + ".json")) throw new Error("informe um backup garimpo-*.db (com o .json ao lado)");
    if (fs.existsSync(b)) throw new Error("destino já existe");
    const files = [{ name: path.basename(a), data: fs.readFileSync(a) }, { name: path.basename(a) + ".json", data: fs.readFileSync(a + ".json") }];
    for (const suf of [".assets", ".inbox", ".studio"]) { const d = a.replace(/\.db$/, suf); if (fs.existsSync(d)) for (const n of fs.readdirSync(d)) files.push({ name: `${path.basename(d)}__${n}`, data: fs.readFileSync(path.join(d, n)) }); }
    fs.writeFileSync(b, encryptBuffer(makeZip(files), pass)); console.log(`OK cifrado: ${b} (${files.length} arquivos)`);
  } else if (cmd === "decrypt") {
    if (fs.existsSync(b)) throw new Error("destino já existe");
    fs.writeFileSync(b, decryptBuffer(fs.readFileSync(a), pass)); console.log(`OK decifrado em ${b} (ZIP; abra com o Explorador/tar)`);
  } else console.log("Uso: encrypt <backup.db> <saida.enc> | decrypt <entrada.enc> <saida.zip>   (senha em BACKUP_PASSPHRASE)");
} catch (e) { console.log("FALHA " + e.message); process.exit(1); }

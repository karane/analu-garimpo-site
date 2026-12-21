// Quarentena de arquivos recebidos dos agentes: pasta PRIVADA fora de public/, nome = SHA-256, nunca executada nem importada.
import fs from "node:fs";
import path from "node:path";
const DIR = () => path.resolve(process.env.AGENT_INBOX_DIR || path.join(process.cwd(), "agent-inbox"));
export function storeInbox(buf, sha, ext) { fs.mkdirSync(DIR(), { recursive: true }); const f = `${sha}.${ext}`; fs.writeFileSync(path.join(DIR(), f), buf); return f; }
export function inboxPath(file) { return /^[a-f0-9]{64}\.(png|jpg|webp|pdf)$/.test(file || "") ? path.join(DIR(), file) : null; }

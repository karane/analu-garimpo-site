// Armazenamento de mídia da curadoria, SEPARADO do restante do sistema.
// Hoje: pasta local (media-store/, fora do Git e fora de public/). O cadastro guarda apenas o caminho
// "/midia/<chave>", nunca o disco. Para ligar um serviço gratuito de arquivos depois, troque só o driver
// abaixo (put/read/remove) e a rota /midia: o cadastro de ofertas não muda.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// A chave é o SHA-256 do conteúdo: o mesmo arquivo nunca é guardado duas vezes e o backup confere a integridade.
export const KEY_RE = /^[a-f0-9]{64}\.(mp4|jpg|png|webp)$/;
export const MIME = { mp4: "video/mp4", jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const dir = () => path.resolve(process.env.MEDIA_DIR || "media-store");

export const localDriver = {
  name: "local",
  async put(buf, ext) {
    if (!MIME[ext]) throw new Error("extensão não permitida");
    fs.mkdirSync(dir(), { recursive: true });
    const key = `${crypto.createHash("sha256").update(buf).digest("hex")}.${ext}`;
    const file = path.join(dir(), key);
    if (!fs.existsSync(file)) fs.writeFileSync(file, buf, { flag: "wx" });
    return key;
  },
  async stat(key) {
    if (!KEY_RE.test(key)) return null;
    try { const s = fs.statSync(path.join(dir(), key)); return s.isFile() ? { size: s.size } : null; } catch { return null; }
  },
  stream(key, range) {
    return fs.createReadStream(path.join(dir(), key), range);
  },
  async remove(key) {
    if (KEY_RE.test(key)) try { fs.unlinkSync(path.join(dir(), key)); } catch {}
  },
};
export const mediaStore = () => localDriver;

/** Endereço que o cadastro aceita: https externo OU mídia já enviada ("/midia/<chave>"). Vazio/inválido = null. */
export function mediaRef(raw) {
  const v = String(raw || "").trim();
  const m = v.match(/^\/midia\/([a-f0-9]{64}\.(mp4|jpg|png|webp))$/);
  if (m) return v;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch { return null; }
}
export const isLocalMedia = (v) => /^\/midia\//.test(String(v || ""));

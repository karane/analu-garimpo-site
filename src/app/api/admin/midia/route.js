import { isAdmin } from "@/lib/auth";
import { mediaStore } from "@/lib/media-store";
import { sniffAsset } from "@/lib/brand-defs";
import { mp4Info, videoWarnings, VIDEO_MAX_BYTES, IMAGE_MAX_BYTES } from "@/lib/mp4-info";
export const dynamic = "force-dynamic";

const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

// Envio de foto/capa/vídeo pelo painel. Só administradora logada, mesma origem, tipo conferido pelo CONTEÚDO do arquivo.
export async function POST(req) {
  if (!(await isAdmin())) return json({ erro: "Sessão expirada. Entre de novo no painel." }, 401);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return json({ erro: "Origem não permitida." }, 403);
  let form;
  try { form = await req.formData(); } catch { return json({ erro: "Envio inválido." }, 400); }
  const kind = String(form.get("kind") || "");
  const file = form.get("file");
  if (!["image", "video"].includes(kind) || !file || typeof file === "string") return json({ erro: "Envio inválido." }, 400);
  const buf = Buffer.from(await file.arrayBuffer());
  if (kind === "video") {
    if (buf.length > VIDEO_MAX_BYTES) return json({ erro: `Vídeo grande demais (${(buf.length / 1048576).toFixed(0)} MB). O limite é 30 MB; o ideal é abaixo de 8 MB.` }, 413);
    const info = mp4Info(buf);
    if (!info) return json({ erro: "Só aceito vídeo em MP4." }, 415);
    const key = await mediaStore().put(buf, "mp4");
    return json({ url: `/midia/${key}`, kind, bytes: buf.length, info, warnings: videoWarnings(info, buf.length) });
  }
  if (buf.length > IMAGE_MAX_BYTES) return json({ erro: "Imagem acima de 5 MB." }, 413);
  const s = sniffAsset(buf);
  if (!s.ok || !s.mime.startsWith("image/")) return json({ erro: "Só aceito imagem PNG, JPG ou WebP." }, 415);
  const key = await mediaStore().put(buf, s.ext === "jpeg" ? "jpg" : s.ext);
  return json({ url: `/midia/${key}`, kind, bytes: buf.length, warnings: [] });
}

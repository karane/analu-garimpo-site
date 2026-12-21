import { Readable } from "node:stream";
import { mediaStore, KEY_RE, MIME } from "@/lib/media-store";
export const dynamic = "force-dynamic";

// Mídia pública da curadoria (fotos e vídeos enviados pelo painel). Só chaves no formato exato; suporta Range (vídeo no celular).
export async function GET(req, { params }) {
  const { key } = await params;
  const st = KEY_RE.test(key) ? await mediaStore().stat(key) : null;
  if (!st) return new Response("Não encontrado", { status: 404 });
  const type = MIME[key.split(".").pop()];
  const base = { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", "Content-Security-Policy": "default-src 'none'; sandbox" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
    let end = m[1] && m[2] ? Number(m[2]) : st.size - 1;
    end = Math.min(end, st.size - 1);
    if (start > end || start >= st.size) return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${st.size}` } });
    return new Response(Readable.toWeb(mediaStore().stream(key, { start, end })), { status: 206, headers: { ...base, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(mediaStore().stream(key)), { headers: { ...base, "Content-Length": String(st.size) } });
}

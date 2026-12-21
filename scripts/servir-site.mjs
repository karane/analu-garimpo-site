// Servidor local mínimo para ver a versão estática (com Range para vídeo e os cabeçalhos do _headers).
//   node scripts/servir-site.mjs [pasta=dist] [porta=4000]
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const dir = path.resolve(process.argv[2] || "dist"), port = Number(process.argv[3] || 4000);
const tipos = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp4": "video/mp4", ".woff2": "font/woff2", ".txt": "text/plain", ".svg": "image/svg+xml" };
const hdr = {};
try { let cur = null; for (const l of fs.readFileSync(path.join(dir, "_headers"), "utf8").split(/\r?\n/)) { if (/^\S/.test(l) && l.trim()) { cur = l.trim(); hdr[cur] = {}; } else if (cur && l.includes(":")) { const i = l.indexOf(":"); hdr[cur][l.slice(0, i).trim()] = l.slice(i + 1).trim(); } } } catch {}
const headersPara = (p) => { const r = {}; for (const [k, v] of Object.entries(hdr)) { const pre = k.replace(/\*$/, ""); if (k === "/*" || p.startsWith(pre)) Object.assign(r, v); } return r; };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(dir, p);
  const rel = path.relative(dir, f);
  if (rel.startsWith("..") || path.isAbsolute(rel)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f)) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Não encontrado"); return; }
  const st = fs.statSync(f), h = { "content-type": tipos[path.extname(f).toLowerCase()] || "application/octet-stream", "accept-ranges": "bytes", ...headersPara(p) };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (m) { const a = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2])), b = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
    res.writeHead(206, { ...h, "content-range": `bytes ${a}-${b}/${st.size}`, "content-length": b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(res); return; }
  res.writeHead(200, { ...h, "content-length": st.size }); fs.createReadStream(f).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`Servindo ${dir} em http://localhost:${port}`));

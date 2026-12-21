// Lê, sem biblioteca externa, o essencial de um MP4: duração, dimensões (já considerando rotação de celular)
// e se o índice (moov) vem antes dos dados (necessário para começar a tocar rápido na web).
function boxes(buf, start, end) {
  const out = [];
  let o = start;
  while (o + 8 <= end) {
    let size = buf.readUInt32BE(o), hdr = 8;
    const type = buf.toString("latin1", o + 4, o + 8);
    if (size === 1) { if (o + 16 > end) break; size = Number(buf.readBigUInt64BE(o + 8)); hdr = 16; }
    else if (size === 0) size = end - o;
    if (size < hdr || o + size > end) break;
    out.push({ type, s: o + hdr, e: o + size, at: o });
    o += size;
  }
  return out;
}

export function mp4Info(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16 || buf.toString("latin1", 4, 8) !== "ftyp") return null;
  const top = boxes(buf, 0, buf.length);
  const moov = top.find((b) => b.type === "moov");
  const mdat = top.find((b) => b.type === "mdat");
  if (!moov) return { duration: null, width: null, height: null, faststart: false };
  const inner = boxes(buf, moov.s, moov.e);
  let duration = null;
  const mvhd = inner.find((b) => b.type === "mvhd");
  if (mvhd) {
    const v = buf[mvhd.s];
    const ts = v === 1 ? buf.readUInt32BE(mvhd.s + 20) : buf.readUInt32BE(mvhd.s + 12);
    const du = v === 1 ? Number(buf.readBigUInt64BE(mvhd.s + 24)) : buf.readUInt32BE(mvhd.s + 16);
    if (ts > 0) duration = du / ts;
  }
  let width = null, height = null;
  for (const trak of inner.filter((b) => b.type === "trak")) {
    const tkhd = boxes(buf, trak.s, trak.e).find((b) => b.type === "tkhd");
    if (!tkhd) continue;
    const v = buf[tkhd.s];
    const m = tkhd.s + (v === 1 ? 52 : 40); // matriz de transformação (a, b, ...)
    const w = buf.readUInt32BE(tkhd.s + (v === 1 ? 88 : 76)) / 65536, h = buf.readUInt32BE(tkhd.s + (v === 1 ? 92 : 80)) / 65536;
    if (!(w > 0 && h > 0)) continue; // trilha de áudio
    const a = buf.readInt32BE(m), b = buf.readInt32BE(m + 4);
    const rotated = a === 0 && Math.abs(b) === 65536;
    width = rotated ? h : w; height = rotated ? w : h;
    break;
  }
  return { duration, width, height, faststart: !mdat || moov.at < mdat.at };
}

export const VIDEO_WARN_BYTES = 8 * 1024 * 1024; // acima disso pesa no 4G
export const VIDEO_MAX_BYTES = 30 * 1024 * 1024;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Avisos em português simples (não bloqueiam; só o limite máximo bloqueia). */
export function videoWarnings(info, bytes) {
  const w = [];
  if (bytes > VIDEO_WARN_BYTES) w.push(`Arquivo pesado para celular (${(bytes / 1048576).toFixed(1)} MB). Tente deixar abaixo de 8 MB.`);
  if (!info) return w;
  if (info.duration != null && (info.duration < 10 || info.duration > 18)) w.push(`Duração de ${info.duration.toFixed(1)} s. O ideal é de 10 a 18 segundos.`);
  if (info.width && info.height && info.height <= info.width) w.push("O vídeo não está na vertical (9:16).");
  if (!info.faststart) w.push("O arquivo não está otimizado para a web e pode demorar para começar. Exporte com a opção de início rápido.");
  return w;
}

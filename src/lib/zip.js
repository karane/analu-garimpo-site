// Gravador ZIP mínimo (sem compressão, "store"), sem dependências. Nomes sanitizados; usado para exportar pacotes.
import zlib from "node:zlib";
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
export function safeName(n) { return String(n).normalize("NFKD").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "_").slice(0, 80) || "arquivo"; }
/** files: [{ name, data: Buffer|string }] */
export function makeZip(files) {
  const parts = [], central = []; let offset = 0;
  const seen = new Set();
  for (const f of files) {
    let name = safeName(f.name); if (seen.has(name)) name = `${seen.size}_${name}`; seen.add(name);
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), "utf8");
    const nameB = Buffer.from(name, "utf8"), crc = zlib.crc32(data);
    const local = Buffer.concat([u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nameB.length), u16(0), nameB]);
    parts.push(local, data);
    central.push(Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nameB.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nameB]));
    offset += local.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cd.length), u32(offset), u16(0)]);
  return Buffer.concat([...parts, cd, end]);
}

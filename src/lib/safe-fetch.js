// Busca de URLs externas com proteção contra SSRF. Use SEMPRE isto (e nunca fetch direto)
// no importador de produtos ou em qualquer coisa que busque uma URL informada por alguém.
//
// Proteções: só http/https nas portas 80/443; resolve o DNS e bloqueia IPs privados/locais/
// de metadados (inclui IPv6 e IPv4 embutido); conecta no IP já validado (evita DNS rebinding);
// revalida cada redirecionamento (máx. 3); limite de tempo e de tamanho da resposta.

import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

function ipv4ToInt(ip) {
  return ip.split(".").reduce((a, b) => a * 256 + Number(b), 0);
}
const V4_BLOCKS = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

export function isBlockedIp(ip) {
  const kind = net.isIP(ip);
  if (kind === 4) {
    const n = ipv4ToInt(ip);
    return V4_BLOCKS.some(([base, bits]) => {
      const size = 2 ** (32 - bits);
      const start = Math.floor(ipv4ToInt(base) / size) * size;
      return n >= start && n < start + size;
    });
  }
  if (kind === 6) {
    const x = ip.toLowerCase();
    const mapped = x.match(/^(?:::ffff:|::)(\d+\.\d+\.\d+\.\d+)$/); // IPv4 embutido
    if (mapped) return isBlockedIp(mapped[1]);
    if (x === "::" || x === "::1") return true;
    if (/^f[cd]/.test(x)) return true; // fc00::/7 privado
    if (/^fe[89ab]/.test(x)) return true; // fe80::/10 link-local
    if (/^ff/.test(x)) return true; // multicast
    return false;
  }
  return true; // não é IP válido
}

async function resolveSafe(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "");
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isBlockedIp(a.address))) {
    throw new Error("Endereço não permitido.");
  }
  return addrs[0].address;
}

function requestOnce(url, ip) {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        timeout: TIMEOUT_MS,
        headers: { "User-Agent": "GarimpoSociety-Importer/1.0", Accept: "text/html,application/json;q=0.9,*/*;q=0.1" },
        // conecta no IP já validado; o Host/SNI continuam sendo o do site
        lookup: (_h, opts, cb) =>
          opts && opts.all ? cb(null, [{ address: ip, family: net.isIP(ip) }]) : cb(null, ip, net.isIP(ip)),
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, url).toString() });
        }
        const chunks = [];
        let size = 0;
        res.on("data", (c) => {
          size += c.length;
          if (size > MAX_BYTES) return req.destroy(new Error("Resposta grande demais."));
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      }
    );
    req.on("timeout", () => req.destroy(new Error("Tempo esgotado.")));
    req.on("error", reject);
    req.end();
  });
}

/** Retorna { status, headers, body (Buffer), finalUrl }. Lança erro se algo não for permitido. */
export async function safeFetch(input) {
  let url = new URL(String(input));
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Protocolo não permitido.");
    if (url.username || url.password) throw new Error("URL com credenciais não permitida.");
    const port = url.port || (url.protocol === "https:" ? "443" : "80");
    if (port !== "80" && port !== "443") throw new Error("Porta não permitida.");
    const ip = await resolveSafe(url.hostname);
    const r = await requestOnce(url, ip);
    if (r.redirect) {
      url = new URL(r.redirect);
      continue;
    }
    return { ...r, finalUrl: url.toString() };
  }
  throw new Error("Redirecionamentos demais.");
}

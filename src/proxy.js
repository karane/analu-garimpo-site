import { NextResponse } from "next/server";
import { pixelConfig } from "@/lib/pixel";

// CSP por requisição, com nonce (sem 'unsafe-inline' para scripts). Conforme o guia oficial do Next.js
// (node_modules/next/dist/docs/app/guides/content-security-policy.md). Exige renderização dinâmica.
// Atributos style="" do React ainda precisam de 'unsafe-inline' em style-src-attr (risco baixo: não executa script).
export function proxy(request) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`, // dev: o Next injeta estilos sem nonce (só em desenvolvimento)
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' https:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}${pixelConfig() ? " https://www.facebook.com https://connect.facebook.net" : ""}`, // Meta só se o Pixel estiver ligado
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};

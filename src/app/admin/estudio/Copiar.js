"use client";
import { useState } from "react";
export default function Copiar({ texto, rotulo = "Copiar" }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="ab sm" onClick={async () => { try { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1800); } catch { setOk(false); } }}>{ok ? "Copiado ✓" : rotulo}</button>;
}

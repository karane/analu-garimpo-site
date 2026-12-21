"use client";
import { useRef, useState } from "react";

// Envia o arquivo para /api/admin/midia e preenche o campo do cadastro (image_url / video_url) com "/midia/<chave>".
// Vídeo: o navegador também gera a capa (um quadro do vídeo) e a envia como imagem de capa.
function setField(name, value) {
  const el = document.querySelector(`[name="${name}"]`);
  if (!el) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}
async function send(kind, file) {
  const fd = new FormData(); fd.set("kind", kind); fd.set("file", file);
  const r = await fetch("/api/admin/midia", { method: "POST", body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || "Não consegui enviar.");
  return j;
}
function frameOf(file) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto";
    const url = URL.createObjectURL(file); v.src = url;
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error("não li o vídeo")); };
    v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
    v.onseeked = () => {
      const c = document.createElement("canvas");
      const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => { URL.revokeObjectURL(url); b ? resolve(new File([b], "capa.jpg", { type: "image/jpeg" })) : reject(new Error("sem capa")); }, "image/jpeg", 0.85);
    };
  });
}

export default function MediaUpload({ kind }) {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true); setMsg({ t: "Enviando…" });
    try {
      const out = await send(kind, file);
      setField(kind === "video" ? "video_url" : "image_url", out.url);
      const warns = [...(out.warnings || [])];
      let note = kind === "video" ? "Vídeo enviado." : "Foto enviada.";
      if (kind === "video") {
        try {
          const cover = await send("image", await frameOf(file));
          setField("video_poster", cover.url);
          note += " Capa gerada a partir do vídeo.";
        } catch { warns.push("Não consegui gerar a capa sozinha. Envie uma imagem de capa abaixo."); }
      }
      note += " Falta salvar o produto.";
      setMsg({ t: note, warns });
    } catch (err) { setMsg({ t: err.message, bad: true }); }
    setBusy(false); if (input.current) input.current.value = "";
  };

  const own = () => {
    if (kind === "video") {
      const cb = document.querySelector('[name="video_authorized"]'); if (cb && !cb.checked) cb.click();
      setField("video_source", "Gravado pela Analu"); setField("video_owner", "Analu"); setField("video_license", "Mídia própria da titular do site");
    }
  };

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <input ref={input} type="file" accept={kind === "video" ? "video/mp4" : "image/png,image/jpeg,image/webp"} onChange={pick} disabled={busy} />
      {msg && <div role="status" style={{ fontSize: ".85rem", color: msg.bad ? "#8a3b2a" : "inherit" }}>
        <div>{msg.t}</div>
        {(msg.warns || []).map((w) => <div key={w} style={{ color: "#8a5430" }}>Atenção: {w}</div>)}
      </div>}
      {kind === "video" && <button type="button" className="ab" onClick={own}>Este vídeo é meu: preencher a autorização</button>}
    </div>
  );
}

"use client";
import { useState, useTransition } from "react";
import { novoServico, rotacionar } from "./actions";

// A credencial fica só na memória desta tela: não vai para URL, armazenamento do navegador nem log.
export default function Credencial({ rotateId }) {
  const [cred, setCred] = useState(null);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      {!rotateId && <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="nome do serviço (ex.: runtime local)" aria-label="nome do serviço" style={{ marginRight: 8 }} />}
      <button className="ab" disabled={pending || (!rotateId && !name.trim())} onClick={() => start(async () => { setCred(await (rotateId ? rotacionar(rotateId) : novoServico(name))); setName(""); })}>
        {pending ? "Gerando…" : rotateId ? "Rotacionar credencial" : "Criar serviço"}
      </button>
      {cred && (
        <div className="callout" style={{ marginTop: 12 }} role="status">
          <span><b>Copie agora para <code>runtime/.env.agent</code> (arquivo fora do Git). Não será mostrado de novo.</b>
            <span style={{ display: "block", marginTop: 8, fontFamily: "monospace", userSelect: "all", wordBreak: "break-all" }}>AGENT_SERVICE_ID={cred.id}<br />AGENT_SECRET={cred.secret}<br />PANEL_URL=http://localhost:3000</span>
            <button className="ab sm" style={{ marginTop: 8 }} onClick={() => setCred(null)}>Já copiei, ocultar</button></span>
        </div>
      )}
    </div>
  );
}

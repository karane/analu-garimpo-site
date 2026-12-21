"use client";

import { useState, useTransition } from "react";
import { newRecoveryCodes } from "../actions";

// Os códigos ficam só na memória desta tela: não vão para URL, armazenamento do navegador nem log.
export default function RecoveryCodes({ remaining }) {
  const [codes, setCodes] = useState(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <p className="subt">Códigos de uso único para entrar se você perder o celular. Restam <b>{remaining}</b>. Gerar novos invalida os anteriores e encerra as outras sessões.</p>
      <button className="ab" disabled={pending} onClick={() => start(async () => { const r = await newRecoveryCodes(); if (r?.codes) setCodes(r.codes); })}>
        {pending ? "Gerando…" : "Gerar novos códigos de recuperação"}
      </button>
      {codes && (
        <div className="callout" style={{ marginTop: 12 }} role="status">
          <span><b>Guarde agora, em local seguro e offline (papel ou gerenciador de senhas). Não serão mostrados de novo.</b>
            <span style={{ display: "block", marginTop: 8, fontFamily: "monospace", columns: 2, userSelect: "all" }}>{codes.map((c) => <span key={c} style={{ display: "block" }}>{c}</span>)}</span>
            <button className="ab sm" style={{ marginTop: 8 }} onClick={() => setCodes(null)}>Já guardei, ocultar</button></span>
        </div>
      )}
    </div>
  );
}

"use client";
import { useId, useRef } from "react";

// Botão de envio que pede confirmação antes (ações destrutivas). Usa <dialog> nativo (foco e Esc tratados pelo navegador).
export default function ConfirmButton({ children, formAction, title, message, confirmLabel = "Confirmar", className = "ab danger", ...rest }) {
  const dlg = useRef(null), btn = useRef(null), ok = useRef(false);
  const id = useId();
  return (
    <>
      <button
        ref={btn} type="submit" formAction={formAction} className={className} {...rest}
        onClick={(e) => {
          if (ok.current) { ok.current = false; return; }
          e.preventDefault();
          dlg.current?.showModal();
        }}
      >{children}</button>
      <dialog ref={dlg} aria-labelledby={id}>
        <h3 id={id}>{title}</h3>
        <p>{message}</p>
        <div className="acts">
          <button type="button" className="ab" onClick={() => dlg.current?.close()}>Cancelar</button>
          <button type="button" className="ab danger" onClick={() => { dlg.current?.close(); ok.current = true; btn.current?.form?.requestSubmit(btn.current); }}>{confirmLabel}</button>
        </div>
      </dialog>
    </>
  );
}

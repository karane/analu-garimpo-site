"use client";

import { useActionState } from "react";
import { login } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <main className="login">
      <div className="card box">
        <div className="mark" aria-hidden="true">G</div>
        <h1>Painel Garimpo</h1>
        <p className="s">Acesso restrito à administração.</p>
        <form action={action}>
          <label className="fld"><span className="t">E-mail</span><input type="email" name="email" required autoComplete="username" /></label>
          <label className="fld"><span className="t">Senha</span><input type="password" name="password" required autoComplete="current-password" /></label>
          <label className="fld"><span className="t">Código do aplicativo autenticador</span><input type="text" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={16} placeholder="6 dígitos (se a verificação em duas etapas estiver ativa)" /></label>
          {state?.error && <div className="callout bad" role="alert" style={{ margin: 0 }}>{state.error}</div>}
          <button className="ab primary" disabled={pending} style={{ padding: "12px 16px" }}>{pending ? "Entrando…" : "Entrar"}</button>
        </form>
      </div>
    </main>
  );
}

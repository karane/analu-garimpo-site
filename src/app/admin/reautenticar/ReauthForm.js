"use client";

import { useActionState } from "react";
import { reauth } from "../actions";

export default function ReauthForm({ next, mfa }) {
  const [state, action, pending] = useActionState(reauth, null);
  return (
    <form action={action} style={{ maxWidth: 420 }}>
      <input type="hidden" name="next" value={next} />
      <label className="fld"><span className="t">Senha</span><input type="password" name="password" required autoComplete="current-password" /></label>
      {mfa && <label className="fld"><span className="t">Código do aplicativo autenticador</span><input type="text" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={16} required /></label>}
      {state?.error && <div className="callout bad" role="alert">{state.error}</div>}
      <button className="ab primary" disabled={pending}>{pending ? "Confirmando…" : "Confirmar identidade"}</button>
    </form>
  );
}

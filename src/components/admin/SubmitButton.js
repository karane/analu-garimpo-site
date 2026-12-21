"use client";
import { useFormStatus } from "react-dom";

export default function SubmitButton({ children, pendingText = "Salvando…", className = "ab primary", ...rest }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending} aria-busy={pending} {...rest}>{pending ? pendingText : children}</button>;
}

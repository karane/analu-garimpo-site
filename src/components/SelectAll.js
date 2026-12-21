"use client";

// Marca/desmarca todas as caixas name="ids" do mesmo formulário.
export default function SelectAll() {
  return (
    <input
      type="checkbox"
      aria-label="Selecionar todos"
      onChange={(e) =>
        e.target.form?.querySelectorAll('input[name="ids"]').forEach((c) => (c.checked = e.target.checked))
      }
    />
  );
}

"use client";

import { useEffect } from "react";

// Avisa o servidor, uma vez por aba, quais produtos foram exibidos (base da taxa de clique).
export default function ViewBeacon({ ids }) {
  const key = ids.join(",");
  useEffect(() => {
    if (!key || sessionStorage.getItem("gv") === key) return;
    sessionStorage.setItem("gv", key);
    fetch("/api/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: key.split(",").map(Number) }),
      keepalive: true,
    }).catch(() => {});
  }, [key]);
  return null;
}

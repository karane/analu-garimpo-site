"use client";
import { useEffect, useState } from "react";
import Icon from "@/components/admin/Icon";

export default function Toast({ message }) {
  const [show, setShow] = useState(!!message);
  useEffect(() => {
    if (!message) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 5000);
    return () => clearTimeout(t);
  }, [message]);
  if (!show || !message) return null;
  return <div className="toast" role="status"><Icon name="check" /> {message}</div>;
}

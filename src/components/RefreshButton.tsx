"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

// Bouton « Actualiser » : force le rechargement des données Pennylane
// (invalide le cache 24 h) puis rafraîchit l'affichage.
export function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      await fetch("/api/refresh", { method: "POST" });
      startTransition(() => router.refresh());
    } finally {
      setLoading(false);
    }
  }

  const busy = loading || isPending;
  return (
    <button
      onClick={refresh}
      disabled={busy}
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium text-foreground hover:bg-surface-2 hover:border-border-strong disabled:opacity-50 transition-colors"
    >
      <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
      {busy ? "Actualisation…" : "Actualiser"}
    </button>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type ProjSalaryRow = {
  month: string;
  label: string;
  fallback: number; // masse salariale par défaut (base + embauche) si non saisie
  saved: number | null; // valeur saisie (override) ou null
};

/**
 * Saisie de la masse salariale projetée MOIS PAR MOIS. Chaque cellule enregistre à la
 * volée (KV). Vide = on retombe sur le plan (base + embauche).
 */
export function ProjSalaryGrid({ rows, disabled }: { rows: ProjSalaryRow[]; disabled: boolean }) {
  const router = useRouter();
  const [vals, setVals] = useState<Record<string, string>>(
    () => Object.fromEntries(rows.map((r) => [r.month, r.saved != null ? String(r.saved) : ""])),
  );
  const [busy, setBusy] = useState<string | null>(null);

  async function save(month: string, raw: string) {
    setBusy(month);
    try {
      const res = await fetch("/api/proj-salary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, amount: raw === "" ? null : Number(raw) }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      /* on laisse la valeur locale */
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <p className="text-xs text-muted mb-2">
        Saisis une masse salariale pour un mois donné (prioritaire sur le plan « base + embauche »).
        Laisse vide pour suivre le plan. Enregistrement automatique.
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <label key={r.month} className="flex items-center justify-between gap-2 text-sm">
            <span className="text-muted capitalize truncate">{r.label}</span>
            <input
              type="number"
              min={0}
              step="50"
              inputMode="decimal"
              disabled={disabled || busy === r.month}
              value={vals[r.month] ?? ""}
              placeholder={String(Math.round(r.fallback))}
              onChange={(e) => setVals((v) => ({ ...v, [r.month]: e.target.value }))}
              onBlur={(e) => {
                const raw = e.target.value.trim();
                if (raw !== (r.saved != null ? String(r.saved) : "")) save(r.month, raw);
              }}
              className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm w-28 text-right tabular-nums outline-none focus:border-accent disabled:opacity-50"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

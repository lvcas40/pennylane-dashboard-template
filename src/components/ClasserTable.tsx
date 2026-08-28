"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { AmbiguousItem } from "@/lib/kpis";
import type { LineCategory } from "@/lib/types";
import { eurHT } from "@/lib/format";

const LABELS: Record<LineCategory, string> = {
  cafe: "Café (conso)",
  oneoff: "Vente one-off",
  location: "Location (loyer machine)",
  entretien: "Entretien (service)",
};

export function ClasserTable({
  items,
  disabled,
}: {
  items: AmbiguousItem[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const [choices, setChoices] = useState<Record<string, LineCategory>>(() =>
    Object.fromEntries(items.map((i) => [i.key, i.category])),
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const pending = items.filter((i) => !i.resolved).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (!showResolved && i.resolved) return false;
      if (!q) return true;
      return i.customerName.toLowerCase().includes(q) || i.label.toLowerCase().includes(q);
    });
  }, [items, query, showResolved]);

  async function change(item: AmbiguousItem, category: LineCategory) {
    const prev = choices[item.key];
    setChoices((c) => ({ ...c, [item.key]: category }));
    setSavingKey(item.key);
    try {
      const res = await fetch("/api/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: item.key, category }),
      });
      if (!res.ok) throw new Error();
      startTransition(() => router.refresh());
    } catch {
      setChoices((c) => ({ ...c, [item.key]: prev })); // rollback
      alert("Enregistrement impossible. Réessayez.");
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4 flex-wrap">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher (client ou libellé)…"
          className="w-full sm:max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <label className="flex items-center gap-2 text-sm text-muted select-none">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
          />
          Afficher les lignes déjà classées
        </label>
      </div>

      <div className="bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Détail</th>
                <th className="px-4 py-3 font-medium text-right">Montant HT</th>
                <th className="px-4 py-3 font-medium">Catégorie</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => (
                <tr key={i.key} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 tabular-nums text-muted whitespace-nowrap">
                    {new Date(i.date).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="px-4 py-3 font-medium">{i.customerName}</td>
                  <td className="px-4 py-3">{i.label || "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{eurHT(i.amountHT)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <select
                        value={choices[i.key] ?? i.category}
                        disabled={disabled || savingKey === i.key}
                        onChange={(e) => change(i, e.target.value as LineCategory)}
                        className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent disabled:opacity-50"
                      >
                        {(Object.keys(LABELS) as LineCategory[]).map((c) => (
                          <option key={c} value={c}>
                            {LABELS[c]}
                          </option>
                        ))}
                      </select>
                      {i.resolved && <span className="text-xs text-accent">✓ classée</span>}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    {items.length === 0
                      ? "Aucune ligne douteuse — tout est classé automatiquement."
                      : pending === 0
                        ? "Tout est classé 🎉 — coche la case pour revoir les lignes déjà classées."
                        : `Aucune ligne ne correspond à « ${query} ».`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted">
        {pending} ligne(s) à trancher{showResolved ? ` · ${items.length - pending} déjà classée(s)` : ""}.
      </p>
    </div>
  );
}

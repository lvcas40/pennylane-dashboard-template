"use client";

import { useMemo, useState } from "react";
import type { OneoffItem } from "@/lib/kpis";
import { eurHT } from "@/lib/format";

export function OneoffTable({ items }: { items: OneoffItem[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.customerName.toLowerCase().includes(q) || i.label.toLowerCase().includes(q),
    );
  }, [items, query]);

  const total = filtered.reduce((s, i) => s + i.amountHT, 0);

  return (
    <div className="flex flex-col gap-4">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher (client ou libellé)…"
        className="w-full sm:max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
      />

      <div className="bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Détail</th>
                <th className="px-4 py-3 font-medium text-right">Montant HT</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i, idx) => (
                <tr key={idx} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 tabular-nums text-muted whitespace-nowrap">
                    {new Date(i.date).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="px-4 py-3 font-medium">{i.customerName}</td>
                  <td className="px-4 py-3">{i.label || "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{eurHT(i.amountHT)}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted">
                    Aucun one-off ne correspond à « {query} ».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted">
        {filtered.length} ligne(s) · total {eurHT(total)} HT.
      </p>
    </div>
  );
}

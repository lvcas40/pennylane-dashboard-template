"use client";

import { useMemo, useState } from "react";
import type { ReceivableItem } from "@/lib/kpis";
import { eurHT } from "@/lib/format";

export function ImpayesTable({ items }: { items: ReceivableItem[] }) {
  const [query, setQuery] = useState("");
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (onlyOverdue && !i.overdue) return false;
      if (!q) return true;
      return i.customerName.toLowerCase().includes(q);
    });
  }, [items, query, onlyOverdue]);

  const overdueTotal = items.filter((i) => i.overdue).reduce((s, i) => s + i.remainingTTC, 0);
  const upcomingTotal = items.filter((i) => !i.overdue).reduce((s, i) => s + i.remainingTTC, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4 flex-wrap">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un client…"
          className="w-full sm:max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <label className="flex items-center gap-2 text-sm text-muted select-none">
          <input
            type="checkbox"
            checked={onlyOverdue}
            onChange={(e) => setOnlyOverdue(e.target.checked)}
          />
          En retard uniquement
        </label>
      </div>

      <div className="bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th className="px-4 py-3 font-medium">Date facture</th>
                <th className="px-4 py-3 font-medium">Échéance</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium text-right">Reste dû TTC</th>
                <th className="px-4 py-3 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => (
                <tr key={i.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 tabular-nums text-muted whitespace-nowrap">
                    {new Date(i.date).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-muted whitespace-nowrap">
                    {i.deadline ? new Date(i.deadline).toLocaleDateString("fr-FR") : "—"}
                  </td>
                  <td className="px-4 py-3 font-medium">{i.customerName}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{eurHT(i.remainingTTC)}</td>
                  <td className="px-4 py-3">
                    {i.overdue ? (
                      <span className="text-danger font-medium whitespace-nowrap">
                        En retard ({i.daysLate} j)
                      </span>
                    ) : (
                      <span className="text-muted">À échoir</span>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    {items.length === 0
                      ? "Aucun impayé — tout est encaissé. 🎉"
                      : "Aucune facture ne correspond au filtre."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted">
        {filtered.length} facture(s) affichée(s) · <span className="text-danger">en retard {eurHT(overdueTotal)}</span> · à venir {eurHT(upcomingTotal)} (TTC, factures 2026).
      </p>
    </div>
  );
}

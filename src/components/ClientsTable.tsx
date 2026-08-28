"use client";

import { useMemo, useState } from "react";
import type { ClientRow } from "@/lib/kpis";
import { eurHT } from "@/lib/format";
import { CategoryBadge, TrendArrow } from "./ui";

export function ClientsTable({ rows }: { rows: ClientRow[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [rows, query]);

  return (
    <div className="flex flex-col gap-4">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher un client…"
        className="w-full sm:max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
      />

      <div className="bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium text-right">CA 12 mois (HT)</th>
                <th className="px-4 py-3 font-medium">Catégorie</th>
                <th className="px-4 py-3 font-medium text-center">Tendance</th>
                <th className="px-4 py-3 font-medium text-right">Dernier mois</th>
                <th className="px-4 py-3 font-medium text-right">Factures</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.customerId} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{r.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{eurHT(r.total12m)}</td>
                  <td className="px-4 py-3">
                    <CategoryBadge category={r.dominantCategory} />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <TrendArrow trend={r.trend} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted">
                    {eurHT(r.lastMonthAmount)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted">
                    {r.invoiceCount12m}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    Aucun client ne correspond à « {query} ».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted">
        {filtered.length} client(s). Montants HT réels (calculés ligne par ligne selon la TVA).
      </p>
    </div>
  );
}

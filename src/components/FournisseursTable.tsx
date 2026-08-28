"use client";

import { useMemo, useState } from "react";
import type { SupplierListRow } from "@/lib/charges";
import { eurHT } from "@/lib/format";
import { TrendArrow } from "./ui";

const CAT_LABEL: Record<string, string> = {
  capex: "CAPEX machines",
  variable: "Achats variables",
  fixed: "Charges fixes",
  other: "Autres",
};
const CAT_CLASS: Record<string, string> = {
  capex: "bg-[var(--oneoff)]",
  variable: "bg-[var(--cafe)]",
  fixed: "bg-[var(--recurrent)]",
  other: "bg-muted",
};

export function FournisseursTable({ rows }: { rows: SupplierListRow[] }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (cat && r.category !== cat) return false;
      return !q || r.name.toLowerCase().includes(q);
    });
  }, [rows, query, cat]);

  const total = filtered.reduce((s, r) => s + r.total12m, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4 flex-wrap">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un fournisseur…"
          className="w-full sm:max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          className="rounded-lg border border-border bg-surface px-2 py-2 text-sm outline-none focus:border-accent"
        >
          <option value="">Toutes catégories</option>
          {Object.entries(CAT_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th className="px-4 py-3 font-medium">Fournisseur</th>
                <th className="px-4 py-3 font-medium">Catégorie</th>
                <th className="px-4 py-3 font-medium text-right">Achats 12 mois HT</th>
                <th className="px-4 py-3 font-medium text-center">Factures</th>
                <th className="px-4 py-3 font-medium text-center">Tendance</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.supplierId} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{r.name}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span className={`inline-block w-2.5 h-2.5 rounded-full ${CAT_CLASS[r.category]}`} />
                      {CAT_LABEL[r.category] ?? r.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{eurHT(r.total12m)}</td>
                  <td className="px-4 py-3 text-center tabular-nums text-muted">{r.invoiceCount}</td>
                  <td className="px-4 py-3 text-center">
                    <TrendArrow trend={r.trend} />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    Aucun fournisseur ne correspond au filtre.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted">
        {filtered.length} fournisseur(s) · total {eurHT(total)} HT sur 12 mois.
      </p>
    </div>
  );
}

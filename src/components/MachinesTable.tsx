"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { MachineSaleItem } from "@/lib/kpis";
import { eurHT } from "@/lib/format";

export function MachinesTable({
  items,
  disabled,
}: {
  items: MachineSaleItem[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [costs, setCosts] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((i) => [i.key, i.costHT ? String(i.costHT) : ""])),
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.customerName.toLowerCase().includes(q) || i.label.toLowerCase().includes(q),
    );
  }, [items, query]);

  async function save(item: MachineSaleItem, raw: string) {
    const costHT = Number(raw) || 0;
    setSavingKey(item.key);
    try {
      const res = await fetch("/api/machine-cost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: item.key, costHT }),
      });
      if (!res.ok) throw new Error();
      startTransition(() => router.refresh());
    } catch {
      alert("Enregistrement impossible. Réessayez.");
    } finally {
      setSavingKey(null);
    }
  }

  const saleTotal = filtered.reduce((s, i) => s + i.saleHT, 0);
  const costTotal = filtered.reduce((s, i) => s + (Number(costs[i.key]) || 0), 0);

  return (
    <div className="flex flex-col gap-4">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Rechercher (client ou modèle)…"
        className="w-full sm:max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
      />

      <div className="bg-surface border border-border rounded-2xl overflow-hidden">
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full text-sm data-table">
            <thead>
              <tr className="text-left text-muted border-b border-border">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Machine</th>
                <th className="px-4 py-3 font-medium text-right">Vente HT</th>
                <th className="px-4 py-3 font-medium text-right">Coût d’achat HT</th>
                <th className="px-4 py-3 font-medium text-right">Marge</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => {
                const cost = Number(costs[i.key]) || 0;
                const margin = i.saleHT - cost;
                return (
                  <tr key={i.key} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 tabular-nums text-muted whitespace-nowrap">
                      {new Date(i.date).toLocaleDateString("fr-FR")}
                    </td>
                    <td className="px-4 py-3 font-medium">{i.customerName}</td>
                    <td className="px-4 py-3">{i.label}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{eurHT(i.saleHT)}</td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={disabled || savingKey === i.key}
                        value={costs[i.key] ?? ""}
                        onChange={(e) => setCosts((c) => ({ ...c, [i.key]: e.target.value }))}
                        onBlur={(e) => !disabled && save(i, e.target.value)}
                        placeholder="—"
                        className="w-28 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-right tabular-nums outline-none focus:border-accent disabled:opacity-50"
                      />
                    </td>
                    <td
                      className={`px-4 py-3 text-right tabular-nums ${cost > 0 ? (margin >= 0 ? "text-success" : "text-danger") : "text-muted"}`}
                    >
                      {cost > 0 ? eurHT(margin) : "—"}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    {items.length === 0
                      ? "Aucune vente de machine détectée."
                      : `Aucune vente ne correspond à « ${query} ».`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted">
        {filtered.length} vente(s) · total ventes {eurHT(saleTotal)} · coûts saisis {eurHT(costTotal)}{" "}
        · marge {eurHT(saleTotal - costTotal)} HT. Saisis le coût d’achat de chaque machine (mémorisé
        à la sortie du champ).
      </p>
    </div>
  );
}

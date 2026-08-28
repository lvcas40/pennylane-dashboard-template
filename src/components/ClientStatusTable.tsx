"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClientStatus } from "@/lib/types";
import { eurHT } from "@/lib/format";

export type StatusRow = {
  customerId: number;
  name: string;
  total12m: number;
  lastMonthAmount: number;
  droppedToZero: boolean; // actif sur 12 mois mais 0 le dernier mois → candidat churn
};

const STATUS_LABELS: Record<ClientStatus, string> = {
  actif: "Actif",
  resilie: "Résilié",
  pause: "En pause",
  trou: "Trou de facturation",
  ponctuel: "Ponctuel",
};
const OPTIONS: ClientStatus[] = ["actif", "resilie", "pause", "trou", "ponctuel"];

export function ClientStatusTable({
  rows,
  statuses,
  disabled,
}: {
  rows: StatusRow[];
  statuses: Record<string, ClientStatus>;
  disabled: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<Record<string, ClientStatus>>(statuses);
  const [busy, setBusy] = useState<number | null>(null);
  const [onlyDropped, setOnlyDropped] = useState(false);

  async function assign(customerId: number, status: ClientStatus) {
    setBusy(customerId);
    setState((s) => ({ ...s, [customerId]: status }));
    try {
      const res = await fetch("/api/client-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, status }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setState((s) => ({ ...s, [customerId]: statuses[customerId] ?? "actif" }));
    } finally {
      setBusy(null);
    }
  }

  const shown = onlyDropped ? rows.filter((r) => r.droppedToZero) : rows;
  const droppedCount = rows.filter((r) => r.droppedToZero).length;
  const selectCls =
    "rounded-lg border border-border bg-surface px-2 py-1 text-sm outline-none focus:border-accent disabled:opacity-50";

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
        <p className="text-xs text-muted">
          {droppedCount} client(s) passé(s) à zéro le dernier mois (candidats churn). Un
          « Résilié » compte comme churn ; « Trou » / « Ponctuel » non.
        </p>
        <label className="text-xs flex items-center gap-1.5 whitespace-nowrap">
          <input
            type="checkbox"
            checked={onlyDropped}
            onChange={(e) => setOnlyDropped(e.target.checked)}
          />
          Seulement les passés à zéro
        </label>
      </div>
      <div className="overflow-x-auto max-h-[28rem] overflow-y-auto">
        <table className="text-sm w-full data-table">
          <thead className="sticky top-0 bg-surface">
            <tr className="text-muted text-left">
              <th className="font-medium px-2 py-1">Client</th>
              <th className="font-medium px-2 py-1 text-right">CA 12 mois</th>
              <th className="font-medium px-2 py-1 text-right">Dernier mois</th>
              <th className="font-medium px-2 py-1">Statut</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const val = state[String(r.customerId)] ?? "actif";
              return (
                <tr
                  key={r.customerId}
                  className={`border-t border-border ${r.droppedToZero ? "bg-danger/5" : ""}`}
                >
                  <td className="px-2 py-1.5">
                    {r.name}
                    {r.droppedToZero && <span className="text-danger text-xs ml-1">● à zéro</span>}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(r.total12m)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(r.lastMonthAmount)}</td>
                  <td className="px-2 py-1.5">
                    <select
                      value={val}
                      disabled={disabled || busy === r.customerId}
                      onChange={(e) => assign(r.customerId, e.target.value as ClientStatus)}
                      className={selectCls}
                    >
                      {OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {STATUS_LABELS[o]}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

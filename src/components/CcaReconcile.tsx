"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BankTxn } from "@/lib/types";
import { eurHT } from "@/lib/format";

/**
 * Rapprochement manuel : chaque virement sortant candidat peut être marqué
 * « remboursement CCA » et attribué à un associé (ou remis à « — non — »).
 */
export function CcaReconcile({
  candidates,
  associateNames,
  reconciliation,
  disabled,
}: {
  candidates: BankTxn[];
  associateNames: string[];
  reconciliation: Record<string, string>;
  disabled: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState<Record<string, string>>(reconciliation);
  const [busy, setBusy] = useState<string | null>(null);

  async function assign(txnId: string, associate: string) {
    setBusy(txnId);
    setState((s) => ({ ...s, [txnId]: associate }));
    try {
      const res = await fetch("/api/cca", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txnId, associate: associate || null }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      // rollback visuel en cas d'échec
      setState((s) => ({ ...s, [txnId]: reconciliation[txnId] ?? "" }));
    } finally {
      setBusy(null);
    }
  }

  if (candidates.length === 0) {
    return (
      <p className="text-sm text-muted">
        Aucun virement sortant candidat détecté (libellés contenant un nom d’associé ou « compte
        courant »). Régénère l’instantané après un remboursement.
      </p>
    );
  }

  const selectCls =
    "rounded-lg border border-border bg-surface px-2 py-1 text-sm outline-none focus:border-accent disabled:opacity-50";

  return (
    <div className="overflow-x-auto">
      <table className="text-sm w-full">
        <thead>
          <tr className="text-muted text-left">
            <th className="font-medium px-2 py-1">Date</th>
            <th className="font-medium px-2 py-1">Libellé</th>
            <th className="font-medium px-2 py-1 text-right">Montant</th>
            <th className="font-medium px-2 py-1">Remboursement CCA</th>
          </tr>
        </thead>
        <tbody>
          {candidates.map((t) => {
            const val = state[String(t.id)] ?? "";
            return (
              <tr key={t.id} className={`border-t border-border ${val ? "bg-accent-soft/40" : ""}`}>
                <td className="px-2 py-1.5 whitespace-nowrap tabular-nums text-muted">{t.date}</td>
                <td className="px-2 py-1.5">{t.label}</td>
                <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(t.amount)}</td>
                <td className="px-2 py-1.5">
                  <select
                    value={val}
                    disabled={disabled || busy === String(t.id)}
                    onChange={(e) => assign(String(t.id), e.target.value)}
                    className={selectCls}
                  >
                    <option value="">— non —</option>
                    {associateNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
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
  );
}

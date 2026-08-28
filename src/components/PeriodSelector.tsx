"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthLabelLong } from "@/lib/format";

/**
 * Sélecteur de période global : flèches préc./suiv., menu déroulant des mois,
 * raccourci « Mois dernier ». Écrit le mois dans l'URL (?mois=YYYY-MM).
 * N'effectue aucun calcul — pilote seulement le paramètre d'URL.
 */
export function PeriodSelector({
  selectedMonth,
  months,
  isPartial,
  lastComplete,
}: {
  selectedMonth: string;
  months: string[];
  isPartial: boolean;
  lastComplete: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function go(ym: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (ym === lastComplete) params.delete("mois");
    else params.set("mois", ym);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  const idx = months.indexOf(selectedMonth);
  const prev = idx > 0 ? months[idx - 1] : null;
  const next = idx >= 0 && idx < months.length - 1 ? months[idx + 1] : null;

  const arrow =
    "grid place-items-center h-8 w-8 rounded-lg border border-border text-foreground hover:bg-surface-2 hover:border-border-strong disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:border-border transition-colors";

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="inline-flex items-center gap-1.5 rounded-xl bg-surface border border-border p-1 shadow-card">
        <button type="button" onClick={() => prev && go(prev)} disabled={!prev} className={arrow} aria-label="Mois précédent">
          <ChevronLeft size={16} />
        </button>
        <select
          value={selectedMonth}
          onChange={(e) => go(e.target.value)}
          className="rounded-lg bg-transparent px-2 py-1 text-sm font-medium outline-none capitalize cursor-pointer hover:bg-surface-2"
        >
          {[...months].reverse().map((m) => (
            <option key={m} value={m}>
              {monthLabelLong(m)}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => next && go(next)} disabled={!next} className={arrow} aria-label="Mois suivant">
          <ChevronRight size={16} />
        </button>
      </div>
      {isPartial && (
        <span className="rounded-full bg-[var(--cafe)]/12 text-[var(--cafe)] text-xs font-semibold px-2.5 py-1">
          en cours · incomplet
        </span>
      )}
      {selectedMonth !== lastComplete && (
        <button
          type="button"
          onClick={() => go(lastComplete)}
          className="rounded-full border border-border px-3 py-1.5 text-sm font-medium text-muted-strong hover:bg-surface-2 hover:text-foreground transition-colors"
        >
          Mois dernier
        </button>
      )}
    </div>
  );
}

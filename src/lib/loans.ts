import type { Loan } from "./types";

// ===========================================================================
//  Intérêts d'emprunt estimés : part intérêts de chaque mensualité, calculée à
//  partir du capital restant amorti mois par mois et d'un TAUX ANNUEL (réglable
//  en config, car le trio capital/mensualité/échéance saisi n'est pas toujours
//  un amortissement cohérent — assurance incluse, échéance approximative).
//  Pur et testable.
// ===========================================================================

export const DEFAULT_LOAN_RATE = 0.04; // 4 %/an par défaut

function ymIndex(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  return y * 12 + (m - 1);
}

/** Capital restant au DÉBUT d'un mois cible, en déroulant l'amortissement depuis le mois de réf. */
function capitalAtMonth(kRef: number, monthly: number, r: number, refMonth: string, targetMonth: string): number {
  const diff = ymIndex(targetMonth) - ymIndex(refMonth);
  let k = kRef;
  if (diff < 0) for (let i = 0; i > diff; i--) k = (k + monthly) / (1 + r);
  else for (let i = 0; i < diff; i++) k = k * (1 + r) - monthly;
  return k;
}

/** Intérêts totaux (tous emprunts) par mois. `remainingCapital` = capital au début de
 *  `referenceMonth`. `annualRate` en décimal (0.04 = 4 %/an). Intérêt plafonné à la mensualité. */
export function loanInterestByMonth(
  loans: Loan[],
  months: string[],
  referenceMonth: string,
  annualRate: number = DEFAULT_LOAN_RATE,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const ym of months) out[ym] = 0;
  for (const l of loans ?? []) {
    if (!l.monthly || l.monthly <= 0 || (l.remainingCapital || 0) <= 0) continue;
    // Taux propre au prêt si connu (relevé bancaire), sinon taux global.
    const r = (l.interestRate ?? annualRate) / 12;
    if (r <= 0) continue;
    for (const ym of months) {
      if (l.endDate && ym > l.endDate) continue; // emprunt terminé
      const k = capitalAtMonth(l.remainingCapital || 0, l.monthly, r, referenceMonth, ym);
      if (k > 0) out[ym] += Math.min(k * r, l.monthly); // l'intérêt ne dépasse pas la mensualité
    }
  }
  return out;
}

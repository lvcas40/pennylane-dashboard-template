// ===========================================================================
//  Période globale du dashboard : mois sélectionné (?mois=YYYY-MM) -> date de
//  référence à passer aux fonctions de calcul EXISTANTES (aucun calcul ne change
//  ici : on ne fait que traduire un mois en referenceDate).
//  Convention des calculs : referenceMonth = mois précédent la referenceDate.
//  Donc pour afficher le mois M, on passe le 15 du mois SUIVANT M.
// ===========================================================================

export const PERIOD_START = "2024-01";

function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** Date de référence telle que computeX(...).referenceMonth === ym. */
export function monthToReferenceDate(ym: string): Date {
  const [y, m] = ym.split("-").map(Number);
  // Date.UTC gère le débordement (m = 12 -> janvier de l'année suivante).
  return new Date(Date.UTC(y, m, 15));
}

/** Liste des mois disponibles, de PERIOD_START au mois calendaire en cours (inclus). */
export function availableMonths(now: Date = new Date()): string[] {
  const end = calMonth(now);
  const out: string[] = [];
  let cur = PERIOD_START;
  while (cur <= end) {
    out.push(cur);
    cur = addMonths(cur, 1);
  }
  return out;
}

export interface ResolvedPeriod {
  selectedMonth: string; // "2026-07"
  referenceDate: Date; // à passer aux computeX(...)
  isPartial: boolean; // true si mois calendaire en cours (incomplet)
  currentMonth: string; // mois calendaire en cours
  lastComplete: string; // dernier mois complet (défaut)
  months: string[]; // liste disponible (ordre chronologique)
}

/** Résout le paramètre ?mois= en une période. Défaut = dernier mois complet. */
export function resolvePeriod(moisParam: string | undefined, now: Date = new Date()): ResolvedPeriod {
  const currentMonth = calMonth(now);
  const lastComplete = addMonths(currentMonth, -1);
  const months = availableMonths(now);
  const valid = moisParam && /^\d{4}-\d{2}$/.test(moisParam) && months.includes(moisParam);
  const selectedMonth = valid ? (moisParam as string) : lastComplete;
  return {
    selectedMonth,
    referenceDate: monthToReferenceDate(selectedMonth),
    isPartial: selectedMonth === currentMonth,
    currentMonth,
    lastComplete,
    months,
  };
}

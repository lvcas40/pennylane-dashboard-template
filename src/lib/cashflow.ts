import type { AppConfig, Invoice, SupplierInvoice } from "./types";

// ===========================================================================
//  Crédit (DSCR) + prévisionnel de trésorerie 90 jours (TTC, car c'est le TTC
//  qui transite en banque). Pur et testable.
// ===========================================================================

export interface CreditData {
  loans: AppConfig["loans"];
  totalMonthly: number;
  totalRemaining: number;
  dscr: number | null; // EBITDA moyen 3 mois / échéances mensuelles
  dscrLevel: "green" | "orange" | "red" | null;
}

export function computeCredit(
  config: AppConfig,
  ebitdaAvg3m: number,
  referenceMonth = "",
): CreditData {
  // On ne compte que les emprunts encore actifs (date de fin >= mois de référence).
  const loans = (config.loans ?? []).filter((l) => !l.endDate || l.endDate >= referenceMonth);
  const totalMonthly = loans.reduce((a, l) => a + (l.monthly || 0), 0);
  const totalRemaining = loans.reduce((a, l) => a + (l.remainingCapital || 0), 0);
  const dscr = totalMonthly > 0 ? ebitdaAvg3m / totalMonthly : null;
  const dscrLevel =
    dscr == null ? null : dscr >= 1.5 ? "green" : dscr >= 1 ? "orange" : "red";
  return { loans, totalMonthly, totalRemaining, dscr, dscrLevel };
}

export interface ForecastWeek {
  label: string; // "sem. du 12/08"
  inflow: number; // encaissements clients attendus
  outflow: number; // décaissements (fournisseurs + emprunts + paie)
  net: number;
  cumulative: number; // cumul du net sur l'horizon (variation de trésorerie)
}

const DAY = 86_400_000;
const WEEKS = 13; // ~90 jours

function midnightUTC(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Prévisionnel 90 jours semaine par semaine :
 * clients à échoir − fournisseurs à payer − échéances d'emprunt − paie.
 */
export function computeForecast90(
  invoices: Invoice[],
  supplierInvoices: SupplierInvoice[],
  config: AppConfig,
  referenceDate: Date = new Date(),
  recurringMonthlyNet = 0, // EBITDA récurrent moyen/mois : encaissements récurrents futurs
): ForecastWeek[] {
  const start = midnightUTC(referenceDate);
  const horizon = start + WEEKS * 7 * DAY;
  const weeks: ForecastWeek[] = Array.from({ length: WEEKS }, (_, i) => {
    const ws = new Date(start + i * 7 * DAY);
    return {
      label: `sem. du ${ws.getUTCDate()}/${String(ws.getUTCMonth() + 1).padStart(2, "0")}`,
      inflow: 0,
      outflow: 0,
      net: 0,
      cumulative: 0,
    };
  });
  const weekOf = (dateStr: string): number => {
    const t = Date.parse(dateStr);
    if (!Number.isFinite(t) || t >= horizon) return -1;
    return Math.max(0, Math.floor((t - start) / (7 * DAY)));
  };

  // Encaissements clients : reste dû par échéance.
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    const rem = inv.remainingTTC ?? 0;
    if (rem <= 0.01 || !inv.deadline) continue;
    const w = weekOf(inv.deadline);
    if (w >= 0) weeks[w].inflow += rem;
  }
  // Décaissements fournisseurs : reste dû par échéance.
  for (const s of supplierInvoices) {
    const rem = s.remainingTTC ?? 0;
    if (rem <= 0.01 || !s.deadline) continue;
    const w = weekOf(s.deadline);
    if (w >= 0) weeks[w].outflow += rem;
  }
  // Échéances d'emprunt lissées par semaine (mensuel × 12 / 52).
  // NB : la paie n'est PAS ajoutée ici — le personnel (saisonnier) est facturé via
  // une agence, donc déjà présent dans les décaissements fournisseurs ci-dessus.
  const loanMonthly = (config.loans ?? []).reduce((a, l) => a + (l.monthly || 0), 0);
  const weeklyFixedOut = (loanMonthly * 12) / 52;

  // Encaissements RÉCURRENTS futurs : le MRR pas encore facturé qui sera émis puis
  // encaissé. On l'ajoute après le délai d'encaissement des factures déjà émises
  // (~5 semaines) pour ne pas double-compter. Base = EBITDA récurrent moyen/mois
  // (opérationnel, net des charges variables/fixes), lissé en hebdomadaire.
  const RECUR_LAG_WEEKS = 5;
  const weeklyRecurring = recurringMonthlyNet > 0 ? (recurringMonthlyNet * 12) / 52 : 0;
  if (weeklyRecurring > 0) {
    for (let i = RECUR_LAG_WEEKS; i < weeks.length; i++) weeks[i].inflow += weeklyRecurring;
  }

  let cum = 0;
  for (const w of weeks) {
    w.outflow += weeklyFixedOut;
    w.net = w.inflow - w.outflow;
    cum += w.net;
    w.cumulative = cum;
  }
  return weeks;
}

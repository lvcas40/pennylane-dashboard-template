import type { ClientStatus, Invoice, SupplierInvoice } from "./types";

// ===========================================================================
//  Récurrence & rétention : churn, NRR 12 mois, LTV. MRR = contrat récurrent
//  (entretien + location + café) HT. Les statuts clients (page /config) fiabilisent
//  le churn : seul « résilié » compte, « trou » / « ponctuel » / « pause » non.
//  Pur et testable.
// ===========================================================================

function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export interface RetentionData {
  referenceMonth: string;
  churnMonthPct: number | null; // churn du dernier mois complet
  churnAvg6mPct: number | null; // churn moyen 6 mois (pondéré par le MRR)
  churnedMrrMonth: number; // MRR perdu (résiliés) le mois de référence
  nrr12mPct: number | null; // net revenue retention sur 12 mois
  cohortMrrNow: number; // MRR actuel de la cohorte d'il y a 12 mois
  cohortMrrThen: number; // MRR de cette cohorte il y a 12 mois
  avgMrrPerClient: number; // panier moyen (MRR / client actif)
  activeClients: number;
  grossMarginPct: number; // marge brute globale sur le récurrent
  ltv: number | null; // valeur vie client (€)
  ltvMonths: number | null; // durée de vie moyenne (mois) = 1 / churn, plafonnée
  ltvCapped: boolean; // true si la durée de vie a été plafonnée (churn trop faible)
  unqualifiedDrops: number; // clients tombés à 0 ce mois, encore « actif » (churn sous-estimé ?)
  churnedCount6m: number; // nb de clients résiliés sur 6 mois
  churnedCountYtd: number; // nb de clients résiliés depuis janvier (année en cours)
  churnedMrrYtd: number; // MRR perdu (résiliés) depuis janvier
}

const CHURN_WINDOW = 6;

export function computeRetention(
  invoices: Invoice[],
  supplierInvoices: SupplierInvoice[],
  statuses: Record<string, ClientStatus>,
  referenceDate: Date = new Date(),
): RetentionData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);

  // MRR (récurrent) par client et par mois.
  const mrr = new Map<number, Map<string, number>>();
  const totalMrr = new Map<string, number>();
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    const rec = (inv.totals.entretien ?? 0) + (inv.totals.location ?? 0) + (inv.totals.cafe ?? 0);
    if (rec === 0) continue;
    let byMonth = mrr.get(inv.customerId);
    if (!byMonth) mrr.set(inv.customerId, (byMonth = new Map()));
    byMonth.set(inv.month, (byMonth.get(inv.month) ?? 0) + rec);
    totalMrr.set(inv.month, (totalMrr.get(inv.month) ?? 0) + rec);
  }
  const clientMrr = (id: number, ym: string) => mrr.get(id)?.get(ym) ?? 0;
  const monthMrr = (ym: string) => totalMrr.get(ym) ?? 0;
  const statusOf = (id: number): ClientStatus => statuses[String(id)] ?? "actif";

  // Churn : un client compte comme résilié le mois où il tombe à 0 (MRR(M-1)>0, MRR(M)=0)
  // ET porte le statut « résilié ». Pondéré par le MRR pour la moyenne 6 mois.
  function churnForMonth(ym: string): { lostMrr: number; baseMrr: number; count: number } {
    const prev = addMonths(ym, -1);
    let lostMrr = 0;
    let count = 0;
    for (const [id, byMonth] of mrr) {
      const prevMrr = byMonth.get(prev) ?? 0;
      if (prevMrr > 0 && clientMrr(id, ym) === 0 && statusOf(id) === "resilie") {
        lostMrr += prevMrr;
        count += 1;
      }
    }
    return { lostMrr, baseMrr: monthMrr(prev), count };
  }

  const cur = churnForMonth(referenceMonth);
  const churnMonthPct = cur.baseMrr > 0 ? (cur.lostMrr / cur.baseMrr) * 100 : null;

  let lost6 = 0;
  let base6 = 0;
  let churnedCount6m = 0;
  for (let k = 0; k < CHURN_WINDOW; k++) {
    const c = churnForMonth(addMonths(referenceMonth, -k));
    lost6 += c.lostMrr;
    base6 += c.baseMrr;
    churnedCount6m += c.count;
  }
  const churnAvg6mPct = base6 > 0 ? (lost6 / base6) * 100 : null;

  // NRR 12 mois : cohorte = clients avec du MRR il y a 12 mois ; on compare leur MRR actuel.
  const then = addMonths(referenceMonth, -12);
  let cohortMrrNow = 0;
  let cohortMrrThen = 0;
  for (const [id, byMonth] of mrr) {
    const thenMrr = byMonth.get(then) ?? 0;
    if (thenMrr > 0) {
      cohortMrrThen += thenMrr;
      cohortMrrNow += clientMrr(id, referenceMonth);
    }
  }
  const nrr12mPct = cohortMrrThen > 0 ? (cohortMrrNow / cohortMrrThen) * 100 : null;

  // Panier moyen (MRR / client actif) le mois de référence.
  let activeClients = 0;
  for (const [, byMonth] of mrr) if ((byMonth.get(referenceMonth) ?? 0) > 0) activeClients += 1;
  const avgMrrPerClient = activeClients > 0 ? monthMrr(referenceMonth) / activeClients : 0;

  // Marge brute globale sur le récurrent (12 mois) : (récurrent − achats variables hors musée) / récurrent.
  let rec12 = 0;
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    if (inv.month <= referenceMonth && inv.month > addMonths(referenceMonth, -12))
      rec12 += (inv.totals.entretien ?? 0) + (inv.totals.location ?? 0) + (inv.totals.cafe ?? 0);
  }
  let var12 = 0;
  for (const s of supplierInvoices) {
    if (s.category === "variable" && !s.museum && s.month <= referenceMonth && s.month > addMonths(referenceMonth, -12))
      var12 += s.amountHT;
  }
  const grossMarginPct = rec12 > 0 ? Math.max(0, Math.min(1, (rec12 - var12) / rec12)) : 0;

  // LTV = panier moyen × marge brute × durée de vie (= 1 / churn mensuel).
  // Sur un faible historique le churn est quasi nul et 1/churn explose (durée de vie
  // irréaliste) : on plafonne la durée de vie à MAX_LTV_MONTHS.
  const MAX_LTV_MONTHS = 60; // plafond réaliste (5 ans)
  const churnRate = churnAvg6mPct != null ? churnAvg6mPct / 100 : null;
  const ltvMonthsRaw = churnRate && churnRate > 0 ? 1 / churnRate : null;
  const ltvCapped = ltvMonthsRaw != null && ltvMonthsRaw > MAX_LTV_MONTHS;
  const ltvMonths = ltvMonthsRaw != null ? Math.min(ltvMonthsRaw, MAX_LTV_MONTHS) : null;
  const ltv = ltvMonths != null ? avgMrrPerClient * grossMarginPct * ltvMonths : null;

  // Résiliés depuis janvier (année en cours) : client « résilié » actuellement à 0, dont le
  // mois de bascule à zéro (mois suivant son dernier mois actif) tombe dans l'année en cours.
  const year = referenceMonth.slice(0, 4);
  let churnedCountYtd = 0;
  let churnedMrrYtd = 0;
  for (const [id, byMonth] of mrr) {
    if (statusOf(id) !== "resilie" || clientMrr(id, referenceMonth) > 0) continue;
    let lastActive = "";
    let lastVal = 0;
    for (const [m, v] of byMonth) if (v > 0 && m > lastActive) ((lastActive = m), (lastVal = v));
    if (lastActive && addMonths(lastActive, 1).slice(0, 4) === year) {
      churnedCountYtd += 1;
      churnedMrrYtd += lastVal;
    }
  }

  // Chutes à 0 non encore qualifiées (statut resté « actif ») : le churn peut être sous-estimé.
  let unqualifiedDrops = 0;
  const prevRef = addMonths(referenceMonth, -1);
  for (const [id, byMonth] of mrr) {
    if ((byMonth.get(prevRef) ?? 0) > 0 && clientMrr(id, referenceMonth) === 0 && statusOf(id) === "actif")
      unqualifiedDrops += 1;
  }

  return {
    referenceMonth,
    churnMonthPct,
    churnAvg6mPct,
    churnedMrrMonth: cur.lostMrr,
    nrr12mPct,
    cohortMrrNow,
    cohortMrrThen,
    avgMrrPerClient,
    activeClients,
    grossMarginPct,
    ltv,
    ltvMonths,
    ltvCapped,
    unqualifiedDrops,
    churnedCount6m,
    churnedCountYtd,
    churnedMrrYtd,
  };
}

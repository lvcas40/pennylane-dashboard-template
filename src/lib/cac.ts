import type { AppConfig, Invoice } from "./types";

// ===========================================================================
//  CAC (coût d'acquisition client) + ratio LTV/CAC. Dépenses d'acquisition
//  saisies à la main (Ads, salons, apporteurs) ; nouveaux clients = 1re facture
//  du mois. Pur et testable.
// ===========================================================================

function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export interface CacData {
  referenceMonth: string;
  hasSpend: boolean; // au moins une dépense d'acquisition saisie
  spendMonth: number;
  newClientsMonth: number;
  cacMonth: number | null;
  spend3m: number;
  newClients3m: number;
  cacAvg3m: number | null;
  ltv: number | null;
  ltvCacRatio: number | null; // LTV / CAC (moyenne 3 mois)
  ltvCacLevel: "green" | "orange" | "red" | null; // >3 vert · 1,5–3 orange · <1,5 rouge
  cacTarget: number; // CAC cible (€/client) pour l'alerte
  cacAboveTarget: boolean; // true si le CAC 3 mois dépasse la cible
}

export function computeCac(
  config: AppConfig,
  invoices: Invoice[],
  ltv: number | null,
  referenceDate: Date = new Date(),
): CacData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);
  const spendMap = config.acquisitionSpend ?? {};
  const hasSpend = Object.values(spendMap).some((v) => (Number(v) || 0) > 0);

  // Nouveaux clients par mois = clients dont la 1re facture (canal client) tombe ce mois.
  const firstMonth = new Map<number, string>();
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    const cur = firstMonth.get(inv.customerId);
    if (!cur || inv.month < cur) firstMonth.set(inv.customerId, inv.month);
  }
  const newInMonth = (ym: string) => {
    let n = 0;
    for (const [, m] of firstMonth) if (m === ym) n += 1;
    return n;
  };
  const spendOf = (ym: string) => Number(spendMap[ym]) || 0;

  const spendMonth = spendOf(referenceMonth);
  const newClientsMonth = newInMonth(referenceMonth);
  const cacMonth = newClientsMonth > 0 && spendMonth > 0 ? spendMonth / newClientsMonth : null;

  let spend3m = 0;
  let newClients3m = 0;
  for (let k = 0; k < 3; k++) {
    const ym = addMonths(referenceMonth, -k);
    spend3m += spendOf(ym);
    newClients3m += newInMonth(ym);
  }
  const cacAvg3m = newClients3m > 0 && spend3m > 0 ? spend3m / newClients3m : null;

  const ltvCacRatio = ltv != null && cacAvg3m && cacAvg3m > 0 ? ltv / cacAvg3m : null;
  const ltvCacLevel =
    ltvCacRatio == null ? null : ltvCacRatio > 3 ? "green" : ltvCacRatio >= 1.5 ? "orange" : "red";

  const cacTarget = config.cacTarget && config.cacTarget > 0 ? config.cacTarget : 800;
  const cacAboveTarget = cacAvg3m != null && cacAvg3m > cacTarget;

  return {
    referenceMonth,
    hasSpend,
    spendMonth,
    newClientsMonth,
    cacMonth,
    spend3m,
    newClients3m,
    cacAvg3m,
    ltv,
    ltvCacRatio,
    ltvCacLevel,
    cacTarget,
    cacAboveTarget,
  };
}

import type { AppConfig, CashflowSnapshot, SupplierInvoice } from "./types";
import type { ForecastWeek } from "./cashflow";

// ===========================================================================
//  Free cash flow, plancher de trésorerie, capacité de pose en autofinancement
//  et alerte 90 jours. TTC (cohérent avec le bloc trésorerie). Pur et testable.
// ===========================================================================

function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export interface InvestingData {
  referenceMonth: string;
  fcfMonth: number; // FCF du dernier mois : flux net réel − CAPEX machines (TTC)
  fcfAvg3m: number; // FCF moyen 3 mois
  netMonth: number; // flux net réel du mois (banque, TTC)
  capexMonthTTC: number; // CAPEX machines du mois (TTC)
  cashFloor: number; // plancher de trésorerie retenu
  cashFloorAuto: boolean; // true si le plancher est calculé (non saisi)
  avgMonthlyOutflow: number; // décaissements d'exploitation médians de l'année (base du plancher auto)
  capexPerMachine: number; // coût moyen TTC d'une machine posée
  capexPerMachineHT: number; // idem en HT (pour le payback, homogène à la marge HT)
  machinesPurchased: number; // nb de machines (détecté ou surchargé)
  machinesOverride: boolean; // true si le nb de machines vient de la config
  headroom: number; // trésorerie au-dessus du plancher (solde consolidé − plancher)
  machinesFromHeadroom: number; // machines finançables tout de suite avec le headroom
  machinesPerMonth: number; // machines/mois autofinançables (FCF moyen 3 mois)
  projectedMinBalance: number; // solde consolidé projeté le plus bas sur 90 j
  belowFloor: boolean; // alerte : la projection 90 j passe sous le plancher
}

export function computeInvesting(
  cashflow: CashflowSnapshot,
  supplierInvoices: SupplierInvoice[],
  config: AppConfig,
  forecast: ForecastWeek[],
  referenceDate: Date = new Date(),
  activeMachines = 0,
): InvestingData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);
  const netByMonth = new Map(cashflow.monthly.map((m) => [m.month, m]));

  // CAPEX machines HORS musée (le musée n'est pas du parc locatif).
  const capexTTCForMonth = (ym: string) =>
    supplierInvoices
      .filter((s) => s.month === ym && s.category === "capex" && !s.museum)
      .reduce((a, s) => a + s.amountTTC, 0);

  const fcfForMonth = (ym: string) => (netByMonth.get(ym)?.net ?? 0) - capexTTCForMonth(ym);

  const netMonth = netByMonth.get(referenceMonth)?.net ?? 0;
  const capexMonthTTC = capexTTCForMonth(referenceMonth);
  const fcfMonth = netMonth - capexMonthTTC;
  let fcf3 = 0;
  for (let k = 0; k < 3; k++) fcf3 += fcfForMonth(addMonths(referenceMonth, -k));
  const fcfAvg3m = fcf3 / 3;

  // Base du plancher auto (1,5 mois) = décaissements d'EXPLOITATION d'un mois « typique »
  // de l'année en cours. On retire le CAPEX (investissement ponctuel) puis on prend la
  // MÉDIANE des mois de l'année en cours : elle reflète l'échelle actuelle tout en
  // ignorant les mois exceptionnels (gros règlement, remboursement CCA). Si l'année est
  // trop jeune (< 4 mois), on retombe sur une moyenne 6 mois glissants.
  const floorYear = referenceMonth.slice(0, 4);
  const yearOutflows: number[] = [];
  for (let k = 0; k < 24; k++) {
    const ym = addMonths(referenceMonth, -k);
    if (ym.slice(0, 4) !== floorYear) break;
    yearOutflows.push(Math.max(0, (netByMonth.get(ym)?.outflow ?? 0) - capexTTCForMonth(ym)));
  }
  const median = (xs: number[]): number => {
    if (!xs.length) return 0;
    const s = [...xs].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  };
  let avgMonthlyOutflow: number;
  if (yearOutflows.length >= 4) {
    avgMonthlyOutflow = median(yearOutflows);
  } else {
    let outSum = 0;
    for (let k = 0; k < 6; k++) {
      const ym = addMonths(referenceMonth, -k);
      outSum += Math.max(0, (netByMonth.get(ym)?.outflow ?? 0) - capexTTCForMonth(ym));
    }
    avgMonthlyOutflow = outSum / 6;
  }
  const configFloor = config.cashFloor ?? 0;
  const cashFloorAuto = !(configFloor > 0);
  const cashFloor = cashFloorAuto ? Math.round(avgMonthlyOutflow * 1.5) : configFloor;

  // CAPEX moyen par machine (TTC) : total CAPEX parc (hors musée) / nb de machines.
  // Défaut du nb de machines = parc actif (clients facturés en récurrent), surchargeable
  // dans Config (le parc réel dépasse ce proxy : Nayax, comptant, etc.).
  const capexInvoices = supplierInvoices.filter((s) => s.category === "capex" && !s.museum);
  const capexTotalTTC = capexInvoices.reduce((a, s) => a + s.amountTTC, 0);
  const capexTotalHT = capexInvoices.reduce((a, s) => a + s.amountHT, 0);
  const override = config.machinesPurchased ?? 0;
  const machinesOverride = override > 0;
  const machinesPurchased = machinesOverride ? override : activeMachines;
  const capexPerMachine = machinesPurchased > 0 ? capexTotalTTC / machinesPurchased : 0;
  const capexPerMachineHT = machinesPurchased > 0 ? capexTotalHT / machinesPurchased : 0;

  const headroom = cashflow.consolidatedBalance - cashFloor;
  const machinesFromHeadroom = capexPerMachine > 0 ? Math.max(0, headroom) / capexPerMachine : 0;
  const machinesPerMonth = capexPerMachine > 0 ? Math.max(0, fcfAvg3m) / capexPerMachine : 0;

  // Projection 90 j : solde consolidé + variation cumulée hebdomadaire ; on garde le point bas.
  let projectedMinBalance = cashflow.consolidatedBalance;
  for (const w of forecast) {
    const bal = cashflow.consolidatedBalance + w.cumulative;
    if (bal < projectedMinBalance) projectedMinBalance = bal;
  }
  const belowFloor = projectedMinBalance < cashFloor;

  return {
    referenceMonth,
    fcfMonth,
    fcfAvg3m,
    netMonth,
    capexMonthTTC,
    cashFloor,
    cashFloorAuto,
    avgMonthlyOutflow,
    capexPerMachine,
    capexPerMachineHT,
    machinesPurchased,
    machinesOverride,
    headroom,
    machinesFromHeadroom,
    machinesPerMonth,
    projectedMinBalance,
    belowFloor,
  };
}

// ===========================================================================
//  Projection 24 mois (2026-2027) — déterministe, auto-dérivée de l'historique.
//  Un seul flux piloté par décision : le rythme de pose de machines louées.
//  Le café du musée reste dissocié (ligne à part). Pur et testable : ne dépend
//  que d'un sous-ensemble structurel du DashboardBundle (pas de server-only).
// ===========================================================================

export type ProjPlan = "prudent" | "tendance" | "ambitieux";
export interface ProjInputs {
  plan: ProjPlan;
  salaryMonthly: number; // masse salariale de BASE (hors embauche projetée)
  hireMonth?: string; // "2026-11" : mois de début de l'embauche projetée
  hireCost?: number; // coût chargé de l'embauche (€/mois)
  /** Masse salariale saisie à la main pour certains mois (prioritaire sur base+embauche). */
  projSalaries?: Record<string, number>;
  feesMonthly?: number; // management fees fondateurs forfaitaires (€/mois) — sinon estimation auto
  feesPayoutPct?: number; // part de l'EBITDA reversée aux dirigeants (0–1, défaut 0,4) pour l'estimation
  projFees?: Record<string, number>; // rémunération dirigeants saisie mois par mois (override ponctuel)
  financeMachines?: boolean; // true (défaut) : machines financées (pas de CAPEX cash à la pose)
  financeRate?: number; // taux annuel du financement machines (défaut 0,04)
  financeMonths?: number; // durée du financement en mois (défaut 60)
  punctualCA?: Record<string, number>; // croissances ponctuelles : CA récurrent ajouté un mois donné (persiste)
}
export interface ProjMonth {
  month: string;
  label: string;
  machines: number;
  recurring: number;
  nayax: number;
  museum: number;
  caTotal: number;
  salary: number; // masse salariale du mois (base + embauche si active)
  fees: number; // rémunération dirigeants appliquée le mois (override, forfait, ou estimation)
  feesEstimate: number; // rémunération estimée (% EBITDA, plafonnée au plancher) — pour le placeholder
  ebitda: number;
  cash: number;
  breakEven: number;
}
export interface ProjData {
  months: ProjMonth[];
  pace: number;
  paceTendance: number;
  mrrPerMachine: number;
  nayaxLevel: number;
  museumRevenue: number;
  museumNet: number;
  variablePct: number;
  fixedRunRate: number;
  capexPerMachine: number;
  startCash: number;
  cashFloor: number;
  salaryMonthly: number;
  defaultSalary: number;
  hireMonth: string | null;
  hireCost: number;
  feesMonthly: number; // fees forfaitaires (0 = estimation auto)
  feesPayoutPct: number; // part d'EBITDA reversée (estimation)
  feesCapacity: number; // fees constants max/mois soutenables dès maintenant (tréso ≥ plancher)
  feesReboundMonth: string | null; // si capacité=0 : 1er mois où la tréso repasse ≥ plancher
  feesCapacityAfter: number; // capacité de fees en démarrant à feesReboundMonth
  financeMachines: boolean;
  financeRate: number;
  financeMonths: number;
  financePerMachine: number; // mensualité de financement par machine (€/mois)
  milestones: {
    breakEvenMonth: string | null;
    ebitda2026: number;
    ebitda2027: number;
    minCash: number;
    minCashMonth: string;
    belowFloor: boolean;
    machinesEnd: number;
  };
}

/** Sous-ensemble structurel du DashboardBundle consommé par la projection. */
export interface ProjSource {
  d: { contract: { current: number } };
  ch: { activeMachines: number; fixedRunRate: number; variableTotal12m: number };
  capexPerMachineHT: number;
  cash: { consolidatedBalance: number };
  inv: { cashFloor: number };
  museum: { revenue: number; result: number };
  config: { loans?: { monthly?: number; endDate?: string }[] };
  p: { salary: number };
  invoices: {
    channel: string;
    month: string;
    customerId: number;
    totals: { entretien?: number; location?: number; cafe?: number; nayax?: number };
  }[];
}

function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}
function shortLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("fr-FR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}
const recOf = (t: ProjSource["invoices"][number]["totals"]) =>
  (t.entretien ?? 0) + (t.location ?? 0) + (t.cafe ?? 0);

export function computeProjection(b: ProjSource, inputs: ProjInputs, referenceDate: Date = new Date()): ProjData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);
  // Horizon : ~24 mois, prolongé jusqu'à décembre de l'année atteinte (pas d'année tronquée).
  const baseLast = addMonths(referenceMonth, 24);
  const lastYear = Number(baseLast.slice(0, 4));
  const [refY, refM] = referenceMonth.split("-").map(Number);
  const HORIZON = lastYear * 12 + 11 - (refY * 12 + (refM - 1));

  const mrrPerMachine = b.d.contract.current / Math.max(1, b.ch.activeMachines);

  // Machines actives (clients facturés en récurrent) un mois donné.
  const activeMachinesInMonth = (ym: string): number => {
    const set = new Set<number>();
    for (const inv of b.invoices) {
      if (inv.channel !== "invoice" || inv.month !== ym) continue;
      if (recOf(inv.totals) > 0) set.add(inv.customerId);
    }
    return set.size;
  };

  // Rythme de pose « tendance » = machines nettes ajoutées/mois sur 6 mois. Les DEUX bornes
  // viennent des factures (cohérent, robuste : pas d'historique -> pace 0).
  const paceTendance = Math.max(
    0,
    Math.round((activeMachinesInMonth(referenceMonth) - activeMachinesInMonth(addMonths(referenceMonth, -6))) / 6),
  );
  const pace =
    inputs.plan === "prudent"
      ? Math.round(paceTendance * 0.5)
      : inputs.plan === "ambitieux"
        ? Math.round(paceTendance * 2)
        : paceTendance;

  // Nayax : moyenne 3 mois du revenu B2B2C (canal nayax).
  let nayaxSum = 0;
  for (let k = 0; k < 3; k++) {
    const ym = addMonths(referenceMonth, -k);
    for (const inv of b.invoices) if (inv.channel === "nayax" && inv.month === ym) nayaxSum += inv.totals.nayax ?? 0;
  }
  const nayaxLevel = nayaxSum / 3;

  // % coût variable = consommables 12 mois / récurrent 12 mois.
  let recurring12m = 0;
  for (let k = 0; k < 12; k++) {
    const ym = addMonths(referenceMonth, -k);
    for (const inv of b.invoices) if (inv.channel === "invoice" && inv.month === ym) recurring12m += recOf(inv.totals);
  }
  const variablePct = recurring12m > 0 ? Math.min(1, b.ch.variableTotal12m / recurring12m) : 0;

  // Café du musée : deux grandeurs distinctes — le CA (revenue) pour la ligne de
  // chiffre d'affaires, le net (result = revenu − charges − salaire) pour l'EBITDA.
  const museumRevenue0 = b.museum.revenue;
  const museumNet0 = b.museum.result;
  // Fermeture le 27/09/2026 : plein jusqu'en août, septembre au prorata (27/30),
  // puis 0 à partir d'octobre 2026.
  const MUSEUM_END_MONTH = "2026-09";
  const MUSEUM_SEPT_FACTOR = 27 / 30;
  const museumFactor = (ym: string): number =>
    ym < MUSEUM_END_MONTH ? 1 : ym === MUSEUM_END_MONTH ? MUSEUM_SEPT_FACTOR : 0;
  const fixedRunRate = b.ch.fixedRunRate;
  const capexPerMachine = b.capexPerMachineHT;
  const startCash = b.cash.consolidatedBalance;
  const cashFloor = b.inv.cashFloor;
  const defaultSalary = b.p.salary;
  const salaryMonthly = inputs.salaryMonthly;
  const hireMonth = inputs.hireMonth && /^\d{4}-\d{2}$/.test(inputs.hireMonth) ? inputs.hireMonth : undefined;
  const hireCost = inputs.hireCost && inputs.hireCost > 0 ? inputs.hireCost : 0;

  const loanDue = (ym: string): number =>
    (b.config.loans ?? [])
      .filter((l) => !l.endDate || l.endDate >= ym)
      .reduce((a, l) => a + (l.monthly ?? 0), 0);

  const feesMonthly = inputs.feesMonthly && inputs.feesMonthly > 0 ? inputs.feesMonthly : 0;
  const feesPayoutPct =
    inputs.feesPayoutPct != null && inputs.feesPayoutPct >= 0 && inputs.feesPayoutPct <= 1
      ? inputs.feesPayoutPct
      : 0.4;

  // Financement des machines : par défaut les nouvelles poses (MAD / location) sont
  // financées (leasing/prêt) => aucune sortie CAPEX cash à la pose, mais une mensualité
  // par machine sur `financeMonths` au taux `financeRate` (modifiable selon le contrat).
  const financeMachines = inputs.financeMachines !== false;
  const financeRate =
    inputs.financeRate != null && inputs.financeRate >= 0 && inputs.financeRate < 1 ? inputs.financeRate : 0.04;
  const financeMonths =
    inputs.financeMonths && inputs.financeMonths > 0 ? Math.round(inputs.financeMonths) : 60;
  const rMonthly = financeRate / 12;
  const financePerMachine = financeMachines
    ? rMonthly > 0
      ? (capexPerMachine * rMonthly) / (1 - Math.pow(1 + rMonthly, -financeMonths))
      : capexPerMachine / financeMonths
    : 0;

  const punctualCA = inputs.punctualCA ?? {};
  // Un palier de CA récurrent tire des charges qui grossissent : le café/consommables
  // (variablePct, via le récurrent) et le leasing des machines implicites du CA
  // (CA / MRR par machine × mensualité de financement).
  const leasePerCA = financeMachines && mrrPerMachine > 0 ? financePerMachine / mrrPerMachine : 0;

  const months: ProjMonth[] = [];
  const cashBaseArr: number[] = []; // trésorerie sans les fees, pour la capacité
  let cashBase = startCash;
  let cumCA = 0; // paliers de CA récurrent cumulés (persistants)
  let cumFees = 0; // rémunération dirigeants cumulée (sortie de cash)
  for (let m = 1; m <= HORIZON; m++) {
    const ym = addMonths(referenceMonth, m);
    const addCA = punctualCA[ym] && punctualCA[ym] > 0 ? punctualCA[ym] : 0;
    cumCA += addCA;
    const machines = b.ch.activeMachines + pace * m; // parc (croissance linéaire du plan)
    const recurring = machines * mrrPerMachine + cumCA; // récurrent + paliers de CA saisis
    const nayax = nayaxLevel;
    const mf = museumFactor(ym);
    const museumRev = museumRevenue0 * mf; // CA musée (ligne chiffre d'affaires)
    const museumNet = museumNet0 * mf; // net musée (contribution à l'EBITDA)
    const variable = variablePct * recurring; // café/consommables grossissent avec le CA
    const due = loanDue(ym);
    // Masse salariale du mois : saisie manuelle prioritaire, sinon base + embauche.
    const override = inputs.projSalaries?.[ym];
    const salary =
      override != null && Number.isFinite(override)
        ? override
        : salaryMonthly + (hireMonth && ym >= hireMonth ? hireCost : 0);
    const ebitda = recurring + nayax - variable - fixedRunRate - salary + museumNet;
    const capex = financeMachines ? 0 : pace * capexPerMachine;
    // Leasing : machines linéaires + machines implicites des paliers de CA saisis.
    const financeOut = financeMachines ? pace * m * financePerMachine + cumCA * leasePerCA : 0;
    const fcf = ebitda - capex - due - financeOut;
    cashBase += fcf;
    cashBaseArr.push(cashBase);
    // Rémunération dirigeants (sortie de cash, hors EBITDA), cumulée. Estimation auto =
    // part de l'EBITDA du mois, plafonnée pour garder la tréso ≥ plancher. Priorité :
    // saisie manuelle du mois > forfait > estimation.
    const cashBeforeFees = cashBase - cumFees; // tréso ce mois si on ne se verse rien
    const feesEstimate = Math.max(0, Math.min(feesPayoutPct * ebitda, cashBeforeFees - cashFloor));
    const feeOverride = inputs.projFees?.[ym];
    const feeThisMonth =
      feeOverride != null && Number.isFinite(feeOverride)
        ? feeOverride
        : feesMonthly > 0
          ? feesMonthly
          : feesEstimate;
    cumFees += feeThisMonth;
    const cash = cashBase - cumFees;
    months.push({
      month: ym,
      label: shortLabel(ym),
      machines,
      recurring,
      nayax,
      museum: museumRev,
      caTotal: recurring + nayax + museumRev,
      salary,
      fees: feeThisMonth,
      feesEstimate,
      ebitda,
      cash,
      breakEven: fixedRunRate + salary + due,
    });
  }

  // Capacité de rémunération : fees constants max/mois tirables dès maintenant en
  // gardant la trésorerie ≥ plancher sur tout l'horizon. Comme le cumul tiré au mois
  // m vaut fees × m, la contrainte cashBase_m − fees × m ≥ plancher donne
  // fees ≤ min_m (cashBase_m − plancher) / m. Arrondi à la dizaine inférieure.
  let feesCapacity = Infinity;
  for (let i = 0; i < cashBaseArr.length; i++) {
    feesCapacity = Math.min(feesCapacity, (cashBaseArr[i] - cashFloor) / (i + 1));
  }
  feesCapacity = Math.max(0, Math.floor(Math.max(0, feesCapacity) / 10) * 10);

  // Capacité nulle dès maintenant (tréso sous plancher) : à partir de quand ?
  // 1er mois où la tréso repasse ≥ plancher, puis capacité en démarrant de là.
  let feesReboundMonth: string | null = null;
  let feesCapacityAfter = 0;
  if (feesCapacity === 0) {
    const reboundIdx = cashBaseArr.findIndex((c) => c >= cashFloor);
    if (reboundIdx >= 0) {
      feesReboundMonth = months[reboundIdx].month;
      let cap = Infinity;
      for (let j = reboundIdx; j < cashBaseArr.length; j++) {
        cap = Math.min(cap, (cashBaseArr[j] - cashFloor) / (j - reboundIdx + 1));
      }
      feesCapacityAfter = Math.max(0, Math.floor(Math.max(0, cap) / 10) * 10);
    }
  }

  const breakEvenMonth = months.find((mo) => mo.recurring >= mo.breakEven)?.month ?? null;
  const sumEbitdaYear = (y: string) =>
    months.filter((mo) => mo.month.startsWith(y)).reduce((a, mo) => a + mo.ebitda, 0);
  let minCash = months[0]?.cash ?? startCash;
  let minCashMonth = months[0]?.month ?? referenceMonth;
  for (const mo of months) if (mo.cash < minCash) ((minCash = mo.cash), (minCashMonth = mo.month));

  return {
    months,
    pace,
    paceTendance,
    mrrPerMachine,
    nayaxLevel,
    museumRevenue: museumRevenue0,
    museumNet: museumNet0,
    variablePct,
    fixedRunRate,
    capexPerMachine,
    startCash,
    cashFloor,
    salaryMonthly,
    defaultSalary,
    hireMonth: hireMonth ?? null,
    hireCost,
    feesMonthly,
    feesPayoutPct,
    feesCapacity,
    feesReboundMonth,
    feesCapacityAfter,
    financeMachines,
    financeRate,
    financeMonths,
    financePerMachine,
    milestones: {
      breakEvenMonth,
      ebitda2026: sumEbitdaYear("2026"),
      ebitda2027: sumEbitdaYear("2027"),
      minCash,
      minCashMonth,
      belowFloor: minCash < cashFloor,
      machinesEnd: months[months.length - 1]?.machines ?? b.ch.activeMachines,
    },
  };
}

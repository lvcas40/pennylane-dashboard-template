import type { AppConfig, Invoice, SupplierInvoice } from "./types";
import { amortizationForMonth, masseSalarialeNormal, computeMuseumSalary, MUSEUM_LABOR_RE } from "./charges";
import { loanInterestByMonth } from "./loans";

// ===========================================================================
//  Bilan annuel (année en cours), agrégé mois par mois :
//  CA → EBITDA consolidé → − amortissements → résultat d'exploitation
//  → − intérêts d'emprunt → résultat avant impôt → − IS → résultat net.
//  IS = barème SAS : 15 % jusqu'à 42 500 € de bénéfice puis 25 %, SI l'abattement
//  est applicable (capital détenu ≥75 % par des personnes physiques) — sinon 25 %
//  plein. BFR + trésorerie inclus. Pur et testable.
// ===========================================================================

const IS_REDUCED_RATE = 0.15;
const IS_FULL_RATE = 0.25;
const IS_THRESHOLD = 42500;

/** IS sur un bénéfice annuel. `reducedRate` = abattement 15 % applicable. */
export function estimateIS(profit: number, reducedRate: boolean): number {
  if (profit <= 0) return 0;
  if (!reducedRate) return IS_FULL_RATE * profit;
  return IS_REDUCED_RATE * Math.min(profit, IS_THRESHOLD) + IS_FULL_RATE * Math.max(0, profit - IS_THRESHOLD);
}

function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}
function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" });
}

export interface BilanMonth {
  month: string;
  label: string;
  ca: number;
  ebitda: number; // consolidé (activité normale + résultat musée)
  amortization: number;
  operatingResult: number;
  interest: number;
  resultBeforeTax: number;
  isTax: number; // IS du mois (marginal sur le cumul)
  resultNet: number;
}

export interface BilanBfr {
  receivables: number; // encours clients TTC
  payables: number; // encours fournisseurs TTC
  stock: number; // stock Cena (HT)
  value: number; // receivables + stock − payables
  days: number | null; // BFR en jours de CA
}

export interface BilanData {
  year: string;
  months: BilanMonth[];
  totals: {
    ca: number;
    ebitda: number;
    amortization: number;
    operatingResult: number;
    interest: number;
    resultBeforeTax: number;
    isTax: number;
    resultNet: number;
  };
  bfr: BilanBfr;
  cash: number; // trésorerie consolidée
}

export interface BilanSource {
  invoices: Invoice[];
  supplierInvoices: SupplierInvoice[];
  config: AppConfig;
  machineCogs: Record<string, number>;
  comptantTotal: number;
  cash: { consolidatedBalance: number };
  stockHT?: number; // stock Cena (musée exclu)
}

export function computeBilan(src: BilanSource, referenceDate: Date = new Date()): BilanData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);
  const year = referenceMonth.slice(0, 4);
  const months: string[] = [];
  for (let m = `${year}-01`; m <= referenceMonth; m = addMonths(m, 1)) months.push(m);

  const reducedRate = src.config.isReducedRate ?? true;

  // Facteur de neutralisation des machines revendues comptant (amortissement).
  const capexTotal = src.supplierInvoices
    .filter((s) => s.category === "capex" && !s.museum)
    .reduce((a, s) => a + s.amountHT, 0);
  const netFactor = capexTotal > 0 ? Math.max(0, 1 - src.comptantTotal / capexTotal) : 1;

  const interestByMonth = loanInterestByMonth(src.config.loans ?? [], months, referenceMonth);

  const sumSupplier = (ym: string, cat: string) =>
    src.supplierInvoices
      .filter((s) => s.month === ym && s.category === cat && !s.museum)
      .reduce((a, s) => a + s.amountHT, 0);

  const out: BilanMonth[] = [];
  let cumulProfit = 0;
  let cumulIs = 0;
  for (const ym of months) {
    let caNormal = 0;
    let museumRev = 0;
    for (const inv of src.invoices) {
      if (inv.month !== ym) continue;
      if (inv.channel === "musee") museumRev += inv.totals.musee ?? 0;
      else caNormal += inv.totals.total;
    }
    const variable = sumSupplier(ym, "variable");
    const fixed = sumSupplier(ym, "fixed");
    const salary = masseSalarialeNormal(src.config, ym);
    const machineCogs = src.machineCogs[ym] ?? 0;
    const ebitdaNormal = caNormal - variable - fixed - salary - machineCogs;

    const museumCharges = src.supplierInvoices
      .filter((s) => s.museum && s.month === ym && !MUSEUM_LABOR_RE.test(s.supplierName))
      .reduce((a, s) => a + s.amountHT, 0);
    const museumSalary = computeMuseumSalary(src.config, src.supplierInvoices, ym).amount;
    const museumResult = museumRev - museumCharges - museumSalary;

    const ebitda = ebitdaNormal + museumResult;
    const amortization = amortizationForMonth(src.supplierInvoices, ym) * netFactor;
    const operatingResult = ebitda - amortization;
    const interest = interestByMonth[ym] ?? 0;
    const resultBeforeTax = operatingResult - interest;

    // IS marginal sur le bénéfice CUMULÉ (télescopage : la somme des IS mensuels =
    // barème appliqué au bénéfice de l'année ; un mois en perte génère un crédit d'IS).
    cumulProfit += resultBeforeTax;
    const isCumul = estimateIS(cumulProfit, reducedRate);
    const isTax = isCumul - cumulIs;
    cumulIs = isCumul;
    const resultNet = resultBeforeTax - isTax;

    out.push({
      month: ym,
      label: monthLabel(ym),
      ca: caNormal + museumRev,
      ebitda,
      amortization,
      operatingResult,
      interest,
      resultBeforeTax,
      isTax,
      resultNet,
    });
  }

  const sum = (k: keyof BilanMonth) => out.reduce((a, r) => a + (r[k] as number), 0);

  // BFR + trésorerie.
  let receivables = 0;
  let caTTC12m = 0;
  const from12 = addMonths(referenceMonth, -11);
  for (const inv of src.invoices) {
    if (inv.channel !== "invoice") continue;
    // BFR centré sur l'année en cours (créances passées irrécouvrables) et hors
    // factures soldées à reliquat résiduel Pennylane.
    const settled = inv.paid === true || inv.status === "paid";
    if (!settled && inv.month.slice(0, 4) === year) receivables += Math.max(0, inv.remainingTTC ?? 0);
    if (inv.month >= from12 && inv.month <= referenceMonth) caTTC12m += inv.amountTTC;
  }
  const payables = src.supplierInvoices.reduce(
    (a, s) =>
      a + (s.paid !== true && (s.month ?? "").slice(0, 4) === year ? Math.max(0, s.remainingTTC ?? 0) : 0),
    0,
  );
  const stock = src.stockHT ?? 0;
  const value = receivables + stock - payables;

  return {
    year,
    months: out,
    totals: {
      ca: sum("ca"),
      ebitda: sum("ebitda"),
      amortization: sum("amortization"),
      operatingResult: sum("operatingResult"),
      interest: sum("interest"),
      resultBeforeTax: sum("resultBeforeTax"),
      isTax: sum("isTax"),
      resultNet: sum("resultNet"),
    },
    bfr: { receivables, payables, stock, value, days: caTTC12m > 0 ? (value / caTTC12m) * 365 : null },
    cash: src.cash.consolidatedBalance,
  };
}

export interface BilanYearProjection {
  months: (BilanMonth & { projected: boolean })[]; // réel + projeté (année complète)
  totals: BilanData["totals"];
  firstProjected: string | null;
}

/**
 * Prolonge le bilan sur les mois RESTANTS de l'année à partir de la projection :
 * EBITDA projeté (consolidé), amortissements et intérêts en run-rate (dernier mois
 * réel), IS télescopé dans la continuité. Donne une estimation d'année pleine.
 */
export function projectBilanYear(
  bilan: BilanData,
  projMonths: { month: string; ca: number; ebitda: number }[],
  config: AppConfig,
): BilanYearProjection {
  const year = bilan.year;
  const reducedRate = config.isReducedRate ?? true;
  const lastActual = bilan.months[bilan.months.length - 1];
  const lastMonth = lastActual?.month ?? `${year}-00`;
  const amortRun = lastActual?.amortization ?? 0;
  const interestRun = lastActual?.interest ?? 0;

  const future = projMonths
    .filter((m) => m.month.slice(0, 4) === year && m.month > lastMonth)
    .sort((a, b) => a.month.localeCompare(b.month));

  let cumulProfit = bilan.totals.resultBeforeTax;
  let cumulIs = bilan.totals.isTax;
  const projRows = future.map((m) => {
    const ebitda = m.ebitda;
    const amortization = amortRun;
    const operatingResult = ebitda - amortization;
    const interest = interestRun;
    const resultBeforeTax = operatingResult - interest;
    cumulProfit += resultBeforeTax;
    const isCumul = estimateIS(cumulProfit, reducedRate);
    const isTax = isCumul - cumulIs;
    cumulIs = isCumul;
    const resultNet = resultBeforeTax - isTax;
    return {
      month: m.month,
      label: monthLabel(m.month),
      ca: m.ca,
      ebitda,
      amortization,
      operatingResult,
      interest,
      resultBeforeTax,
      isTax,
      resultNet,
      projected: true,
    };
  });

  const months = [...bilan.months.map((r) => ({ ...r, projected: false })), ...projRows];
  const sum = (k: keyof BilanMonth) => months.reduce((a, r) => a + (r[k] as number), 0);
  return {
    months,
    totals: {
      ca: sum("ca"),
      ebitda: sum("ebitda"),
      amortization: sum("amortization"),
      operatingResult: sum("operatingResult"),
      interest: sum("interest"),
      resultBeforeTax: sum("resultBeforeTax"),
      isTax: sum("isTax"),
      resultNet: sum("resultNet"),
    },
    firstProjected: future[0]?.month ?? null,
  };
}

import type { AppConfig, Invoice, SupplierInvoice } from "./types";
import { amortizationForMonth, masseSalarialeNormal, salaryBreakdownNormal } from "./charges";

// ===========================================================================
//  Rentabilité (HT) : EBITDA, résultat d'exploitation, point mort, indicateur
//  star (couverture du point mort par le récurrent). Pur et testable.
//  Le CAPEX est EXCLU de l'EBITDA (il passe par les amortissements).
// ===========================================================================

function ymIndex(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  return y * 12 + (m - 1);
}
function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const idx = ymIndex(ym) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export interface ProfitabilityData {
  referenceMonth: string;
  caHT: number; // CA total facturé HT du mois (tous canaux)
  variableHT: number; // achats variables (coût des ventes) HT
  fixedHT: number; // charges fixes HT
  salary: number; // masse salariale NETTE (config, hors musée, − aide à l'emploi)
  salaryGross: number; // brut avant aide
  salaryAid: number; // aide à l'emploi appliquée
  salaryKnown: boolean;
  salaryProvisional: boolean; // true si un salaire provisoire (intérim musée) a été utilisé
  machineCogsMonth: number; // coût des machines vendues comptant (mois)
  feesMonth: number; // management fees des fondateurs (hors EBITDA)
  ebitdaAfterFees: number; // EBITDA − fees de gestion
  ebitda: number; // CA - variables - fixes - salaire - coût ventes machines (hors CAPEX)
  amortization: number; // dotation aux amortissements du mois
  operatingResult: number; // EBITDA - amortissements
  loanMonthly: number; // total échéances d'emprunt / mois (config)
  breakEven: number; // point mort = charges fixes + salaire + échéances
  recurringAvg3m: number; // MRR contrat (location+café) moyen 3 mois
  coveragePct: number | null; // (récurrent moyen 3 mois) / point mort
  ebitdaAvg3m: number; // EBITDA moyen 3 mois (pour le DSCR)
}

/** EBITDA d'un mois : CA HT − variables − fixes − masse salariale − coût ventes machines. */
function ebitdaForMonth(
  invoices: Invoice[],
  supplierInvoices: SupplierInvoice[],
  config: AppConfig,
  ym: string,
  machineCogs: Record<string, number>,
): number {
  const { ca } = monthTotals(invoices, ym);
  return (
    ca -
    chargeMonth(supplierInvoices, ym, "variable") -
    chargeMonth(supplierInvoices, ym, "fixed") -
    masseSalarialeNormal(config, ym) -
    (machineCogs[ym] ?? 0)
  );
}

function monthTotals(invoices: Invoice[], ym: string) {
  let ca = 0,
    recurring = 0;
  for (const inv of invoices) {
    if (inv.month !== ym) continue;
    // ACTIVITÉ NORMALE : le café du musée (canal « musee ») est EXCLU du CA (il a son
    // P&L dédié). Le salaire musée est de même exclu de la masse salariale ci-dessous.
    if (inv.channel === "musee") continue;
    ca += inv.totals.total;
    recurring += (inv.totals.entretien ?? 0) + (inv.totals.location ?? 0) + (inv.totals.cafe ?? 0);
  }
  return { ca, recurring };
}
function chargeMonth(supplierInvoices: SupplierInvoice[], ym: string, cat: string): number {
  return supplierInvoices
    .filter((s) => s.month === ym && s.category === cat && !s.museum)
    .reduce((a, s) => a + s.amountHT, 0);
}

export function computeProfitability(
  invoices: Invoice[],
  supplierInvoices: SupplierInvoice[],
  config: AppConfig,
  referenceDate: Date = new Date(),
  machineCogs: Record<string, number> = {},
  comptantMachineCost = 0,
): ProfitabilityData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);

  const { ca: caHT } = monthTotals(invoices, referenceMonth);
  const variableHT = chargeMonth(supplierInvoices, referenceMonth, "variable");
  const fixedHT = chargeMonth(supplierInvoices, referenceMonth, "fixed");
  const feesMonth = chargeMonth(supplierInvoices, referenceMonth, "fees");
  // Masse salariale de l'activité normale (hors poste musée) nette de l'aide à l'emploi.
  const salBreak = salaryBreakdownNormal(config, referenceMonth);
  const salary = salBreak.net;
  const salaryProvisional = false;
  const salaryKnown = referenceMonth in config.salaries || salBreak.gross > 0;
  const machineCogsMonth = machineCogs[referenceMonth] ?? 0;

  const ebitda = caHT - variableHT - fixedHT - salary - machineCogsMonth;
  let ebitda3 = 0;
  for (let k = 0; k < 3; k++)
    ebitda3 += ebitdaForMonth(invoices, supplierInvoices, config, addMonths(referenceMonth, -k), machineCogs);
  const ebitdaAvg3m = ebitda3 / 3;
  // CAPEX amorti net des machines revendues comptant (proportionnel : on ne peut pas
  // relier une machine vendue à une facture d'achat précise).
  const capexTotal = supplierInvoices
    .filter((s) => s.category === "capex" && !s.museum)
    .reduce((a, s) => a + s.amountHT, 0);
  const netFactor = capexTotal > 0 ? Math.max(0, 1 - comptantMachineCost / capexTotal) : 1;
  const amortization = amortizationForMonth(supplierInvoices, referenceMonth) * netFactor;
  const operatingResult = ebitda - amortization;

  // Échéances des seuls emprunts encore actifs (date de fin >= mois de référence).
  const loanMonthly = (config.loans ?? [])
    .filter((l) => !l.endDate || l.endDate >= referenceMonth)
    .reduce((a, l) => a + (l.monthly || 0), 0);
  const breakEven = fixedHT + salary + loanMonthly;

  // Récurrent moyen 3 mois (location + café) pour l'indicateur star.
  let rec3 = 0;
  for (let k = 0; k < 3; k++) rec3 += monthTotals(invoices, addMonths(referenceMonth, -k)).recurring;
  const recurringAvg3m = rec3 / 3;
  const coveragePct = breakEven > 0 ? (recurringAvg3m / breakEven) * 100 : null;

  return {
    referenceMonth,
    caHT,
    variableHT,
    fixedHT,
    salary,
    salaryGross: salBreak.gross,
    salaryAid: salBreak.aid,
    salaryKnown,
    salaryProvisional,
    machineCogsMonth,
    feesMonth,
    ebitdaAfterFees: ebitda - feesMonth,
    ebitda,
    amortization,
    operatingResult,
    loanMonthly,
    breakEven,
    recurringAvg3m,
    coveragePct,
    ebitdaAvg3m,
  };
}

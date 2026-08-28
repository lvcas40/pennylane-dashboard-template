import "server-only";
import { loadClassifiedInvoices } from "./load";
import { getCashflow, getGeneratedAt, getSupplierInvoices, getStock } from "./data";
import { getConfig, getMachineCosts, getCcaReconciliation, getClientStatuses } from "./kv";
import { computeDashboard, computeMachineSaleItems, machineCogsByMonth } from "./kpis";
import { computeCharges, computeCostStructures, computeMuseumPnL } from "./charges";
import { computeProfitability } from "./profitability";
import { computeCredit, computeForecast90 } from "./cashflow";
import { computeCCA } from "./cca";
import { computeInvesting } from "./investing";
import { computeRetention } from "./retention";
import { computeSubscriptions } from "./subscriptions";
import { computeCac } from "./cac";
import { computeBFR } from "./bfr";
import { computeBilan } from "./bilan";

// ===========================================================================
//  Chargement + calcul UNIQUE, partagé par toutes les pages thématiques et la
//  vue d'ensemble : garantit des chiffres identiques partout. Aucun calcul n'est
//  modifié — c'est exactement le bloc qui vivait en tête de src/app/page.tsx.
//  refDate pilote les KPI mensuels / 3 mois / 12 mois. Le prévisionnel 90 j et la
//  capacité de pose restent ancrés à « maintenant » (forward-looking).
// ===========================================================================

export type DashboardBundle = Extract<Awaited<ReturnType<typeof loadDashboard>>, { status: "ok" }>;

export async function loadDashboard(refDate: Date) {
  const result = await loadClassifiedInvoices();
  if (result.status === "error") {
    return { status: "error" as const, message: result.message };
  }
  const invoices = result.invoices;
  const d = computeDashboard(invoices, refDate);
  const supplierInvoices = getSupplierInvoices();
  const [config, machineCosts, ccaReconciliation, clientStatuses] = await Promise.all([
    getConfig(),
    getMachineCosts(),
    getCcaReconciliation(),
    getClientStatuses(),
  ]);
  const machineItems = computeMachineSaleItems(invoices, machineCosts);
  const machineCogs = machineCogsByMonth(machineItems);
  const comptantTotal = machineItems.reduce((s, i) => s + i.costHT, 0);
  const machineSalesTotal = machineItems.reduce((s, i) => s + i.saleHT, 0);
  const ch = computeCharges(supplierInvoices, invoices, refDate, comptantTotal);
  const p = computeProfitability(invoices, supplierInvoices, config, refDate, machineCogs, comptantTotal);
  const museum = computeMuseumPnL(invoices, supplierInvoices, config, refDate);
  const costStructures = computeCostStructures(supplierInvoices, invoices, refDate);
  const credit = computeCredit(config, p.ebitdaAvg3m, p.referenceMonth);
  // Forward-looking : toujours ancrés à « maintenant ».
  const forecast = computeForecast90(invoices, supplierInvoices, config, new Date(), p.ebitdaAvg3m);
  const cash = getCashflow();
  const cca = computeCCA(config, cash.associateCandidates ?? [], ccaReconciliation, refDate);
  const inv = computeInvesting(cash, supplierInvoices, config, forecast, new Date(), ch.activeMachines);
  // Payback PARC = CAPEX parc ÷ marge cash mensuelle du parc (indépendant du nb de machines).
  // Le compte de machines (surcharge Config, sinon parc actif) ne sert qu'à l'affichage /machine.
  // Payback = métrique STRUCTURELLE du parc, ancrée aux dernières données (mois complet
  // en cours), INDÉPENDANTE du mois sélectionné : elle ne change pas quand on navigue.
  const chNow = computeCharges(supplierInvoices, invoices, new Date(), comptantTotal);
  const machineCount = (config.machinesPurchased ?? 0) > 0 ? (config.machinesPurchased as number) : chNow.activeMachines;
  const capexPerMachineHT = machineCount > 0 ? chNow.parkCapexHT / machineCount : 0;
  const marginPerMachine = machineCount > 0 ? chNow.parkCashMarginMonthly / machineCount : 0;
  const paybackMonths = chNow.parkCashMarginMonthly > 0 ? chNow.parkCapexHT / chNow.parkCashMarginMonthly : null;
  const ret = computeRetention(invoices, supplierInvoices, clientStatuses, refDate);
  const subs = computeSubscriptions(invoices, refDate);
  const cac = computeCac(config, invoices, ret.ltv, refDate);
  // BFR : stock Cena uniquement (musée exclu, cf. museumStockHT à part).
  const stock = getStock();
  const bfr = computeBFR(invoices, supplierInvoices, stock.totalHT, refDate);
  const bilan = computeBilan(
    { invoices, supplierInvoices, config, machineCogs, comptantTotal, cash, stockHT: stock.totalHT },
    refDate,
  );
  const generatedAt = getGeneratedAt();
  // Flux net « du dernier mois » = dernier mois COMPLET. Le mois du snapshot (mois en
  // cours) est partiel et fausserait le chiffre : on l'exclut.
  const snapMonth = (generatedAt ?? new Date().toISOString()).slice(0, 7);
  const completeCashMonths = cash.monthly.filter((m) => m.month < snapMonth);
  const lastCashMonth =
    completeCashMonths[completeCashMonths.length - 1] ?? cash.monthly[cash.monthly.length - 1];

  return {
    status: "ok" as const,
    invoices,
    d,
    supplierInvoices,
    config,
    machineItems,
    machineCogs,
    comptantTotal,
    machineSalesTotal,
    ch,
    p,
    museum,
    costStructures,
    credit,
    forecast,
    cash,
    cca,
    inv,
    machineCount,
    capexPerMachineHT,
    marginPerMachine,
    paybackMonths,
    ret,
    subs,
    cac,
    stock,
    bfr,
    bilan,
    lastCashMonth,
    generatedAt,
  };
}

import type { AppConfig, Invoice, SupplierInvoice } from "./types";

// Fournisseurs d'intérim (main-d'œuvre) — leurs factures taguées « musée » sont du
// SALAIRE, pas une charge variable.
export const MUSEUM_LABOR_RE =
  /monjobsaisonnier|saisonnier|int[ée]rim|manpower|adecco|randstad|synergie|proman|travail temporaire/i;

function isMuseumLabor(s: SupplierInvoice): boolean {
  return Boolean(s.museum) && MUSEUM_LABOR_RE.test(s.supplierName);
}
function museumLaborForMonth(supplierInvoices: SupplierInvoice[], ym: string): number {
  return supplierInvoices
    .filter((s) => s.month === ym && isMuseumLabor(s))
    .reduce((a, s) => a + s.amountHT, 0);
}
function configMuseumSalary(config: AppConfig, ym: string): number {
  const sal = config.salaries?.[ym];
  let sum = 0;
  if (sal && typeof sal === "object")
    for (const [poste, v] of Object.entries(sal)) if (/mus[ée]e/i.test(poste)) sum += Number(v) || 0;
  return sum;
}

/** Salaire café du musée d'un mois : config > facture intérim réelle > provision. */
export function computeMuseumSalary(
  config: AppConfig,
  supplierInvoices: SupplierInvoice[],
  ym: string,
): { amount: number; provisional: boolean } {
  const cfg = configMuseumSalary(config, ym);
  if (cfg > 0) return { amount: cfg, provisional: false };
  const labor = museumLaborForMonth(supplierInvoices, ym);
  if (labor > 0) return { amount: labor, provisional: false };
  const prov = config.provisionalMuseumSalary ?? 0;
  const from = config.provisionalMuseumFrom ?? "2026-06";
  if (prov > 0 && ym >= from) return { amount: prov, provisional: true };
  return { amount: 0, provisional: false };
}

// ===========================================================================
//  KPI de charges (fournisseurs) + amortissements du parc.
//  Montants HT réels. Pur et paramétré par une date de référence => testable.
// ===========================================================================

const AMORT_MONTHS = 60; // amortissement linéaire des machines sur 5 ans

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
function shortLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("fr-FR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

// Fournisseur de café (pour la marge brute café) : grains torréfiés.
const COFFEE_SUPPLIER_RE = /torr[eé]f|caf[eé]/i;

export interface SupplierRow {
  supplierId: number;
  name: string;
  category: string;
  total12m: number;
  trend: "up" | "down" | "stable";
}
export interface CafeMarginPoint {
  month: string;
  label: string;
  revenue: number;
  cost: number;
  costRatioPct: number | null; // coût café / revenu café
}
export interface ChargesData {
  referenceMonth: string;
  fixedCurrent: number;
  fixedRunRate: number; // moyenne 3 mois des charges fixes
  variableCurrent: number;
  capexCurrent: number;
  capexCumulYtd: number;
  amortizationCurrent: number; // dotation du mois
  amortizationSeries: { month: string; label: string; value: number }[];
  topSuppliers: SupplierRow[];
  cafeMargin: CafeMarginPoint[];
  cafeCostRatioPct12m: number | null; // coût café / revenu café, cumul 12 mois (lissé)
  cafeCost12m: number;
  cafeRevenue12m: number;
  activeMachines: number; // proxy = clients facturés (location/café) le mois de réf.
  consumableCostPerMachine: number;
  recurringPerMachine: number; // CA récurrent (entretien+location+café) par machine active
  // Payback : niveau PARC (indépendant du nombre de machines, lissé 12 mois).
  parkCashMarginMonthly: number; // marge cash du parc/mois (récurrent − consommables, hors dotation)
  parkCapexHT: number; // CAPEX HT investi dans le parc (hors musée, net des machines revendues comptant)
  /** Ventilation des achats variables (café/conso, hors musée) par fournisseur, 12 mois. */
  variableBySupplier: { name: string; amount: number; count: number }[];
  variableTotal12m: number;
}

/** Dotation aux amortissements d'un mois : somme des CAPEX (hors musée) encore actifs (/60). */
export function amortizationForMonth(supplierInvoices: SupplierInvoice[], ym: string): number {
  const target = ymIndex(ym);
  let sum = 0;
  for (const s of supplierInvoices) {
    if (s.category !== "capex" || s.museum) continue;
    const start = ymIndex(s.month);
    if (target >= start && target < start + AMORT_MONTHS) sum += s.amountHT / AMORT_MONTHS;
  }
  return sum;
}

/** Masse salariale d'un mois pour l'ACTIVITÉ NORMALE (hors café du musée) :
 *  somme des postes SAUF ceux marqués « musée ». Pas de provision musée. */
/** Salaire BRUT de l'activité normale (postes hors « musée », avant aide). */
function grossNormalSalary(config: AppConfig, ym: string): number {
  const v = config.salaries?.[ym];
  let sum = 0;
  if (v != null) {
    if (typeof v === "number") sum = v; // ancien format à plat = tout normal
    else for (const [poste, val] of Object.entries(v)) if (!/mus[ée]e/i.test(poste)) sum += Number(val) || 0;
  }
  return sum;
}
/** Aide à l'emploi réellement appliquée un mois donné (plafonnée au brut). */
function appliedSalaryAid(config: AppConfig, ym: string, gross: number): number {
  const aid = config.salaryAidMonthly ?? 0;
  const from = config.salaryAidFrom ?? "2026-01";
  const until = config.salaryAidUntil; // fin de l'aide (incluse) ; sinon indéfinie
  const active = aid > 0 && ym >= from && (!until || ym <= until);
  return active ? Math.min(aid, gross) : 0;
}

/** Masse salariale NETTE de l'activité normale (brut hors musée − aide à l'emploi). */
export function masseSalarialeNormal(config: AppConfig, ym: string): number {
  const gross = grossNormalSalary(config, ym);
  return gross - appliedSalaryAid(config, ym, gross);
}

/** Détail brut / aide / net pour l'affichage. */
export function salaryBreakdownNormal(config: AppConfig, ym: string): { gross: number; aid: number; net: number } {
  const gross = grossNormalSalary(config, ym);
  const aid = appliedSalaryAid(config, ym, gross);
  return { gross, aid, net: gross - aid };
}

export function computeCharges(
  supplierInvoices: SupplierInvoice[],
  invoices: Invoice[],
  referenceDate: Date = new Date(),
  comptantMachineCost = 0,
): ChargesData {
  // Toutes ces métriques concernent l'ACTIVITÉ NORMALE (parc machines) : les charges
  // taguées « café du musée » en sont EXCLUES (elles vivent dans le P&L musée dédié),
  // sinon les consommables du musée fausseraient le coût/machine et le payback.
  const capexTotalAll = supplierInvoices
    .filter((s) => s.category === "capex" && !s.museum)
    .reduce((a, s) => a + s.amountHT, 0);
  const netFactor = capexTotalAll > 0 ? Math.max(0, 1 - comptantMachineCost / capexTotalAll) : 1;
  const referenceMonth = addMonths(calMonth(referenceDate), -1); // dernier mois complet
  const refIdx = ymIndex(referenceMonth);
  const year = referenceMonth.slice(0, 4);

  const inMonth = (m: string) => (cat: string) =>
    supplierInvoices
      .filter((s) => s.month === m && s.category === cat && !s.museum)
      .reduce((a, s) => a + s.amountHT, 0);

  const fixedCurrent = inMonth(referenceMonth)("fixed");
  const variableCurrent = inMonth(referenceMonth)("variable");
  const capexCurrent = inMonth(referenceMonth)("capex");

  // Run rate charges fixes = moyenne des 3 derniers mois complets.
  let fixedSum3 = 0;
  for (let k = 0; k < 3; k++) fixedSum3 += inMonth(addMonths(referenceMonth, -k))("fixed");
  const fixedRunRate = fixedSum3 / 3;

  const capexCumulYtd = supplierInvoices
    .filter((s) => s.category === "capex" && !s.museum && s.month.slice(0, 4) === year && s.month <= referenceMonth)
    .reduce((a, s) => a + s.amountHT, 0);

  // Amortissements : dotation du mois + série 12 mois (nette du comptant revendu).
  const amortizationCurrent = amortizationForMonth(supplierInvoices, referenceMonth) * netFactor;
  const amortizationSeries: { month: string; label: string; value: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const ym = addMonths(referenceMonth, -i);
    amortizationSeries.push({
      month: ym,
      label: shortLabel(ym),
      value: amortizationForMonth(supplierInvoices, ym) * netFactor,
    });
  }

  // Top fournisseurs 12 mois glissants (par HT), avec tendance (6 derniers vs 6 précédents).
  const windowStart = ymIndex(addMonths(referenceMonth, -11));
  const midStart = ymIndex(addMonths(referenceMonth, -5));
  const bySupplier = new Map<
    number,
    { name: string; category: string; total: number; recent: number; older: number }
  >();
  for (const s of supplierInvoices) {
    const idx = ymIndex(s.month);
    if (idx < windowStart || idx > refIdx || s.museum) continue;
    let e = bySupplier.get(s.supplierId);
    if (!e) bySupplier.set(s.supplierId, (e = { name: s.supplierName, category: s.category, total: 0, recent: 0, older: 0 }));
    e.total += s.amountHT;
    if (idx >= midStart) e.recent += s.amountHT;
    else e.older += s.amountHT;
  }
  const topSuppliers: SupplierRow[] = [...bySupplier.entries()]
    .map(([supplierId, e]) => ({
      supplierId,
      name: e.name,
      category: e.category,
      total12m: e.total,
      trend: (e.recent > e.older * 1.1 ? "up" : e.recent < e.older * 0.9 ? "down" : "stable") as
        | "up"
        | "down"
        | "stable",
    }))
    .sort((a, b) => b.total12m - a.total12m)
    .slice(0, 10);

  // Marge brute café : coût café (torréfacteurs) vs revenu café, 12 mois.
  const cafeMargin: CafeMarginPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const ym = addMonths(referenceMonth, -i);
    const cost = supplierInvoices
      .filter((s) => s.month === ym && s.category === "variable" && !s.museum && COFFEE_SUPPLIER_RE.test(s.supplierName))
      .reduce((a, s) => a + s.amountHT, 0);
    const revenue = invoices.filter((inv) => inv.month === ym).reduce((a, inv) => a + (inv.totals.cafe ?? 0), 0);
    cafeMargin.push({
      month: ym,
      label: shortLabel(ym),
      revenue,
      cost,
      costRatioPct: revenue > 0 ? (cost / revenue) * 100 : null,
    });
  }

  const cafeCost12m = cafeMargin.reduce((a, p) => a + p.cost, 0);
  const cafeRevenue12m = cafeMargin.reduce((a, p) => a + p.revenue, 0);
  const cafeCostRatioPct12m = cafeRevenue12m > 0 ? (cafeCost12m / cafeRevenue12m) * 100 : null;

  // Parc actif (proxy) = clients facturés en location/café le mois de référence.
  const machines = new Set<number>();
  for (const inv of invoices) {
    if (inv.channel !== "invoice" || inv.month !== referenceMonth) continue;
    if ((inv.totals.entretien ?? 0) > 0 || (inv.totals.location ?? 0) > 0 || (inv.totals.cafe ?? 0) > 0)
      machines.add(inv.customerId);
  }
  const activeMachines = machines.size;
  const consumableCostPerMachine = activeMachines > 0 ? variableCurrent / activeMachines : 0;
  // CA récurrent (entretien + location + café) du mois, par machine active — à mettre
  // en face du coût variable par machine pour lire la marge.
  const recurringMonth = invoices
    .filter((inv) => inv.channel === "invoice" && inv.month === referenceMonth)
    .reduce((a, inv) => a + (inv.totals.entretien ?? 0) + (inv.totals.location ?? 0) + (inv.totals.cafe ?? 0), 0);
  const recurringPerMachine = activeMachines > 0 ? recurringMonth / activeMachines : 0;

  // Marge mensuelle par machine LISSÉE sur 12 mois : pour chaque mois on calcule la marge
  // par machine (récurrent − achats variables hors musée − dotation, le tout / machines
  // actives du mois), puis on moyenne. Évite que le payback saute avec les achats en gros.
  let marginParkSum = 0,
    nPM = 0;
  for (let i = 0; i < 12; i++) {
    const m = addMonths(referenceMonth, -i);
    let rec = 0;
    let nayax = 0;
    let hasData = false;
    for (const inv of invoices) {
      if (inv.month !== m) continue;
      if (inv.channel === "invoice") {
        const r = (inv.totals.entretien ?? 0) + (inv.totals.location ?? 0) + (inv.totals.cafe ?? 0);
        if (r > 0) {
          hasData = true;
          rec += r;
        }
      } else if (inv.channel === "nayax") {
        // Machines mises à dispo (EVOCA/Nayax B2B2C) : revenu Nayax, sans loyer.
        nayax += inv.totals.nayax ?? 0;
        hasData = true;
      }
    }
    if (!hasData) continue;
    const varM = supplierInvoices
      .filter((s) => s.month === m && s.category === "variable" && !s.museum)
      .reduce((a, s) => a + s.amountHT, 0);
    // Marge CASH du parc (récurrent + Nayax − consommables), SANS amortissement : c'est elle
    // qui rembourse le prix d'achat. Déduire la dotation compterait 2× le CAPEX.
    marginParkSum += rec + nayax - varM;
    nPM += 1;
  }
  const parkCashMarginMonthly = nPM ? marginParkSum / nPM : recurringMonth - variableCurrent;
  // CAPEX HT encore investi dans le parc locatif (hors musée, net des machines revendues comptant).
  const parkCapexHT = capexTotalAll * netFactor;

  // Ventilation des achats variables (café/conso, hors musée) par fournisseur, 12 mois glissants.
  const varBySupplier = new Map<string, { amount: number; count: number }>();
  for (const s of supplierInvoices) {
    const idx = ymIndex(s.month);
    if (idx < windowStart || idx > refIdx) continue;
    if (s.category !== "variable" || s.museum) continue;
    const e = varBySupplier.get(s.supplierName) ?? { amount: 0, count: 0 };
    e.amount += s.amountHT;
    e.count += 1;
    varBySupplier.set(s.supplierName, e);
  }
  const variableBySupplier = [...varBySupplier.entries()]
    .map(([name, e]) => ({ name, amount: e.amount, count: e.count }))
    .sort((a, b) => b.amount - a.amount);
  const variableTotal12m = variableBySupplier.reduce((a, s) => a + s.amount, 0);

  return {
    referenceMonth,
    fixedCurrent,
    fixedRunRate,
    variableCurrent,
    capexCurrent,
    capexCumulYtd,
    amortizationCurrent,
    amortizationSeries,
    topSuppliers,
    cafeMargin,
    cafeCostRatioPct12m,
    cafeCost12m,
    cafeRevenue12m,
    activeMachines,
    consumableCostPerMachine,
    recurringPerMachine,
    parkCashMarginMonthly,
    parkCapexHT,
    variableBySupplier,
    variableTotal12m,
  };
}

// --- Structure des coûts (courantes / musée / immobilisations) -------------
// Sous-catégorie inférée pour les factures SANS tag Pennylane, d'après le nom du
// fournisseur (l'IA « projette » au lieu de laisser un fourre-tout « Sans tag »).
export function inferSubcategory(supplierName: string): string {
  const s = (supplierName ?? "").toLowerCase();
  if (/groupement technique|\bg\.?t\.?i\b/.test(s)) return "TPE Nayax (boîtiers machines)";
  if (/nayax/.test(s)) return "Nayax abonnement & fees";
  if (/gasoil|carburant|p[ée]age|parking|\bups\b|united parcel|cycloposteur|transport/.test(s)) return "Logistique & déplacements";
  if (/torr[eé]f|wema coffee/.test(s)) return "Café";
  if (/orle cash|letourville|covifruit|mag'?\s*plus|silodis|auchan|intermarch|\bsp choc\b|vizo-vino/.test(s)) return "Denrées & consommables";
  if (/dan cup|duralex|gobelet/.test(s)) return "Vaisselle & gobelets";
  if (/\bbwt\b|filtration/.test(s)) return "Filtration eau";
  if (/jura|evoca|necta/.test(s)) return "Machines & pièces";
  if (/altair|expertise|comptab/.test(s)) return "Comptabilité & expertise";
  if (/i2mp/.test(s)) return "Services & maintenance";
  if (/pennylane|hostinger|dropcontact|trustweb|infinity gestion|logiciel|\bpaj\b/.test(s)) return "Logiciels & Web";
  if (/alan|\bmma\b|assurance|mutuelle|iard/.test(s)) return "Assurance & mutuelle";
  if (/peinture|plaque|menuiser|brico|castorama|degrigny|domus/.test(s)) return "Aménagement & travaux";
  if (/bologo|v[êe]tement|textile|tenue/.test(s)) return "Vêtements & tenues";
  if (/publicite|\bpsl\b|com'home|support de com/.test(s)) return "Communication";
  if (/restaurant|brasserie|mc ?donald|assador|tipico|hygi[eè]ne/.test(s)) return "Restauration & réception";
  if (/amazon|castorama|bricodis/.test(s)) return "Fournitures diverses";
  return "Divers";
}

export type CostGroup = "variable" | "fixed" | "other" | "museum" | "capex";
export interface TagDetail {
  tag: string;
  amount: number;
}
export interface CostStructure {
  label: string;
  fromMonth: string;
  toMonth: string;
  variable: number; // achats variables hors musée
  fixed: number; // charges fixes hors musée
  other: number; // autres charges hors musée
  courantesTotal: number; // variable + fixed + other (exploitation, hors musée)
  museum: number; // toutes charges taguées « café du musée »
  museumRevenue: number; // encaissements café du musée (brut) sur la période
  capex: number; // immobilisations (machines parc)
  grandTotal: number;
  details: Record<CostGroup, TagDetail[]>; // sous-catégories (tag Pennylane) par groupe
}

/** Ventile les charges d'une plage de mois en 3 blocs distincts (courantes / musée / immo). */
function costStructureForRange(
  supplierInvoices: SupplierInvoice[],
  invoices: Invoice[],
  label: string,
  fromMonth: string,
  toMonth: string,
): CostStructure {
  const start = ymIndex(fromMonth);
  const end = ymIndex(toMonth);
  let museumRevenue = 0;
  for (const inv of invoices) {
    if (inv.channel !== "musee") continue;
    const idx = ymIndex(inv.month);
    if (idx >= start && idx <= end) museumRevenue += inv.totals.musee ?? 0;
  }
  let variable = 0,
    fixed = 0,
    other = 0,
    museum = 0,
    capex = 0;
  const byTag: Record<CostGroup, Map<string, number>> = {
    variable: new Map(),
    fixed: new Map(),
    other: new Map(),
    museum: new Map(),
    capex: new Map(),
  };
  for (const s of supplierInvoices) {
    const idx = ymIndex(s.month);
    if (idx < start || idx > end) continue;
    const group: CostGroup = s.museum
      ? "museum"
      : s.category === "capex"
        ? "capex"
        : s.category === "variable"
          ? "variable"
          : s.category === "fixed"
            ? "fixed"
            : "other";
    if (group === "museum") museum += s.amountHT;
    else if (group === "capex") capex += s.amountHT;
    else if (group === "variable") variable += s.amountHT;
    else if (group === "fixed") fixed += s.amountHT;
    else other += s.amountHT;
    const tag = s.pennylaneTag || inferSubcategory(s.supplierName);
    byTag[group].set(tag, (byTag[group].get(tag) ?? 0) + s.amountHT);
  }
  const toDetails = (m: Map<string, number>): TagDetail[] =>
    [...m.entries()].map(([tag, amount]) => ({ tag, amount })).sort((a, b) => b.amount - a.amount);
  const courantesTotal = variable + fixed + other;
  return {
    label,
    fromMonth,
    toMonth,
    variable,
    fixed,
    other,
    courantesTotal,
    museum,
    museumRevenue,
    capex,
    grandTotal: courantesTotal + museum + capex,
    details: {
      variable: toDetails(byTag.variable),
      fixed: toDetails(byTag.fixed),
      other: toDetails(byTag.other),
      museum: toDetails(byTag.museum),
      capex: toDetails(byTag.capex),
    },
  };
}

/** Structure des coûts sur 3 horizons : mensuel (M-1), trimestriel, année en cours. */
export function computeCostStructures(
  supplierInvoices: SupplierInvoice[],
  invoices: Invoice[],
  referenceDate: Date = new Date(),
): CostStructure[] {
  const to = addMonths(calMonth(referenceDate), -1);
  return [
    costStructureForRange(supplierInvoices, invoices, "Mensuel", to, to),
    costStructureForRange(supplierInvoices, invoices, "Trimestre", addMonths(to, -2), to),
    costStructureForRange(supplierInvoices, invoices, "Année en cours", `${to.slice(0, 4)}-01`, to),
  ];
}

// --- P&L Café du musée (charges taguées + salaire du poste musée) ----------
export interface MuseumSupplierShare {
  name: string;
  amount: number; // HT cumulé depuis l'ouverture
  count: number;
}
export interface MuseumPnL {
  referenceMonth: string;
  revenue: number; // encaissements café du musée (HT, TVA 5,5 % retirée)
  charges: number; // charges fournisseurs taguées « musée » (HT)
  chargesCount: number;
  salary: number; // masse salariale du/des poste(s) musée (ou provision)
  salaryProvisional: boolean; // true si salaire musée provisoire (intérim non facturé)
  result: number; // revenu − charges − salaire
  /** Ventilation des charges musée par fournisseur (= volets : fournil, boissons, gobelets…),
   *  cumulée depuis l'ouverture. Le détail produit n'existe pas (factures mono-ligne). */
  chargesBySupplier: MuseumSupplierShare[];
  chargesCumul: number; // total charges musée depuis l'ouverture (HT)
}

const MUSEE_START_MONTH = "2026-05";

export function computeMuseumPnL(
  invoices: Invoice[],
  supplierInvoices: SupplierInvoice[],
  config: AppConfig,
  referenceDate: Date = new Date(),
): MuseumPnL {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);
  const revenue = invoices
    .filter((i) => i.channel === "musee" && i.month === referenceMonth)
    .reduce((a, i) => a + (i.totals.musee ?? 0), 0);
  // Charges musée HORS intérim (l'intérim est reclassé en salaire ci-dessous).
  const museumCharges = supplierInvoices.filter(
    (s) => s.museum && s.month === referenceMonth && !isMuseumLabor(s),
  );
  const charges = museumCharges.reduce((a, s) => a + s.amountHT, 0);

  // Ventilation par fournisseur, cumulée depuis l'ouverture (les volets du café).
  const bySupplier = new Map<string, { amount: number; count: number }>();
  for (const s of supplierInvoices) {
    if (!s.museum || isMuseumLabor(s) || s.month < MUSEE_START_MONTH) continue;
    const e = bySupplier.get(s.supplierName) ?? { amount: 0, count: 0 };
    e.amount += s.amountHT;
    e.count += 1;
    bySupplier.set(s.supplierName, e);
  }
  const chargesBySupplier = [...bySupplier.entries()]
    .map(([name, e]) => ({ name, amount: e.amount, count: e.count }))
    .sort((a, b) => b.amount - a.amount);
  const chargesCumul = chargesBySupplier.reduce((a, s) => a + s.amount, 0);

  const sal = computeMuseumSalary(config, supplierInvoices, referenceMonth);
  return {
    referenceMonth,
    revenue,
    charges,
    chargesCount: museumCharges.length,
    salary: sal.amount,
    salaryProvisional: sal.provisional,
    result: revenue - charges - sal.amount,
    chargesBySupplier,
    chargesCumul,
  };
}

// --- Vue fournisseurs (page /fournisseurs) ---------------------------------
export interface SupplierListRow extends SupplierRow {
  invoiceCount: number;
  lastDate: string;
}

export function computeSupplierRows(
  supplierInvoices: SupplierInvoice[],
  referenceDate: Date = new Date(),
): SupplierListRow[] {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);
  const refIdx = ymIndex(referenceMonth);
  const windowStart = ymIndex(addMonths(referenceMonth, -11));
  const midStart = ymIndex(addMonths(referenceMonth, -5));
  const map = new Map<
    number,
    { name: string; category: string; total: number; recent: number; older: number; count: number; last: string }
  >();
  for (const s of supplierInvoices) {
    const idx = ymIndex(s.month);
    if (idx < windowStart || idx > refIdx) continue;
    let e = map.get(s.supplierId);
    if (!e)
      map.set(s.supplierId, (e = { name: s.supplierName, category: s.category, total: 0, recent: 0, older: 0, count: 0, last: s.date }));
    e.total += s.amountHT;
    e.count++;
    if (s.date > e.last) e.last = s.date;
    if (idx >= midStart) e.recent += s.amountHT;
    else e.older += s.amountHT;
  }
  return [...map.entries()]
    .map(([supplierId, e]) => ({
      supplierId,
      name: e.name,
      category: e.category,
      total12m: e.total,
      invoiceCount: e.count,
      lastDate: e.last,
      trend: (e.recent > e.older * 1.1 ? "up" : e.recent < e.older * 0.9 ? "down" : "stable") as
        | "up"
        | "down"
        | "stable",
    }))
    .sort((a, b) => b.total12m - a.total12m);
}

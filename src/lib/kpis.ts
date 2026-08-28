import type { Invoice, LineCategory } from "./types";
import { MACHINE_MODEL_RE } from "./classify";

// ===========================================================================
//  Calcul des KPI, à partir des factures dont les LIGNES sont classées.
//  Tous les montants manipulés ici sont en HT (calculé ligne par ligne).
//  Pur et paramétré par une date de référence => testable.
// ===========================================================================

function ymIndex(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  return y * 12 + (m - 1);
}
function indexToYm(idx: number): string {
  const y = Math.floor(idx / 12);
  const m = (idx % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  return indexToYm(ymIndex(ym) + n);
}
function calendarMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export interface MetricWithChange {
  current: number;
  previous: number | null;
  changeVsPrev: number | null;
}
export interface MrrMetric extends MetricWithChange {
  threeMonthsAgo: number | null;
  changeVs3m: number | null;
}
export interface MonthPoint {
  month: string;
  label: string;
  entretien: number;
  location: number;
  cafe: number;
  nayax: number;
  musee: number;
  csa: number;
  oneoff: number;
  total: number;
}
export interface TopClient {
  customerId: number;
  name: string;
  total: number; // HT sur 12 mois
  sharePct: number;
  alert: boolean;
}
export interface ContractionAlert {
  customerId: number;
  name: string;
  from: number;
  to: number;
  dropPct: number;
  fromMonth: string;
  toMonth: string;
}
export interface NewClient {
  customerId: number;
  name: string;
  amount: number;
}
export interface DashboardData {
  referenceMonth: string;
  isCurrentMonthPartial: boolean;
  contract: MetricWithChange; // MRR = contrat récurrent = entretien + location + café
  entretien: MrrMetric; // forfait Service Cena (composante du contrat)
  location: MetricWithChange; // loyer machine (pilier du CA récurrent)
  cafe: MetricWithChange; // café / conso mensuelle (composante du contrat)
  nayax: MetricWithChange; // volet B2B2C (virements Nayax)
  musee: MetricWithChange; // café du musée (encaissements CB)
  csa: { current: number; cumulYtd: number }; // activité CSA (JURA)
  oneoff: { current: number; cumulYtd: number };
  caTotal: {
    current: number;
    cumulYtd: number;
    sameMonthLastYear: number | null;
    cumulYtdLastYear: number | null;
  };
  clientsThisMonth: number;
  averageBasket: number;
  topClients: TopClient[];
  contractionAlerts: ContractionAlert[];
  newClients: NewClient[];
  monthlySeries: MonthPoint[];
  /** Créances clientes (impayés) de l'année en cours, dissociées retard / à venir. */
  receivables: {
    overdueTTC: number; // échéance dépassée
    overdueCount: number;
    upcomingTTC: number; // à échoir (pas encore dû)
    upcomingCount: number;
  };
}

interface MonthAgg {
  entretien: number;
  location: number;
  cafe: number;
  oneoff: number;
  nayax: number;
  musee: number;
  csa: number;
  total: number;
  customers: Set<number>;
}
function emptyAgg(): MonthAgg {
  return { entretien: 0, location: 0, cafe: 0, oneoff: 0, nayax: 0, musee: 0, csa: 0, total: 0, customers: new Set() };
}
type SumKey = LineCategory | "nayax" | "musee" | "csa" | "total";

function variation(cur: number, prev: number | null): number | null {
  if (prev === null || prev === 0) return null;
  return ((cur - prev) / prev) * 100;
}

/** Montant HT total d'une facture sur un mois donné (pour les métriques par client). */
function clientMonthTotal(invoices: Invoice[], customerId: number, ym: string): number {
  let sum = 0;
  for (const inv of invoices) {
    if (inv.customerId === customerId && inv.month === ym) sum += inv.amountHT;
  }
  return sum;
}

export function computeDashboard(
  invoices: Invoice[],
  referenceDate: Date = new Date(),
): DashboardData {
  const byMonth = new Map<string, MonthAgg>();
  const nameById = new Map<number, string>();
  const firstMonthById = new Map<number, string>();

  for (const inv of invoices) {
    let agg = byMonth.get(inv.month);
    if (!agg) byMonth.set(inv.month, (agg = emptyAgg()));
    agg.entretien += inv.totals.entretien ?? 0;
    agg.location += inv.totals.location;
    agg.cafe += inv.totals.cafe;
    agg.oneoff += inv.totals.oneoff;
    agg.nayax += inv.totals.nayax ?? 0;
    agg.musee += inv.totals.musee ?? 0;
    agg.csa += inv.totals.csa ?? 0;
    agg.total += inv.totals.total;

    // Le canal Nayax est un flux B2B2C, pas un client facturé : on l'exclut des
    // métriques par client (comptage clients, top clients, nouveaux, contraction).
    if (inv.channel !== "invoice") continue;
    agg.customers.add(inv.customerId);
    nameById.set(inv.customerId, inv.customerName);
    const first = firstMonthById.get(inv.customerId);
    if (!first || inv.month < first) firstMonthById.set(inv.customerId, inv.month);
  }

  const monthsWithData = [...byMonth.keys()].sort();
  // Les indicateurs du haut portent sur le DERNIER MOIS COMPLET (M-1), pas le mois
  // en cours (partiel) : plus proche de la réalité comptable.
  const referenceMonth = addMonths(calendarMonth(referenceDate), -1);
  const isCurrentMonthPartial = false;

  const get = (ym: string): MonthAgg => byMonth.get(ym) ?? emptyAgg();
  const sel = (ym: string, k: SumKey): number => get(ym)[k];
  const sumRange = (fromYm: string, toYm: string, k: SumKey): number => {
    let sum = 0;
    for (let i = ymIndex(fromYm); i <= ymIndex(toYm); i++) sum += sel(indexToYm(i), k);
    return sum;
  };

  const prevMonth = addMonths(referenceMonth, -1);
  const month3ago = addMonths(referenceMonth, -3);
  const year = referenceMonth.slice(0, 4);
  const monthNum = referenceMonth.slice(5, 7);
  const ytdStart = `${year}-01`;
  const lastYearStart = `${Number(year) - 1}-01`;
  const lastYearSameMonth = `${Number(year) - 1}-${monthNum}`;

  // 1) Entretien = forfait Service Cena
  const entretienCur = sel(referenceMonth, "entretien");
  const entretienPrev = monthsWithData.includes(prevMonth) ? sel(prevMonth, "entretien") : null;
  const entretien3 = monthsWithData.includes(month3ago) ? sel(month3ago, "entretien") : null;
  const entretien: MrrMetric = {
    current: entretienCur,
    previous: entretienPrev,
    changeVsPrev: variation(entretienCur, entretienPrev),
    threeMonthsAgo: entretien3,
    changeVs3m: variation(entretienCur, entretien3),
  };

  // 1b) Location = loyer machine (pilier du CA récurrent)
  const locCur = sel(referenceMonth, "location");
  const locPrev = monthsWithData.includes(prevMonth) ? sel(prevMonth, "location") : null;
  const location: MetricWithChange = {
    current: locCur,
    previous: locPrev,
    changeVsPrev: variation(locCur, locPrev),
  };

  // 2) Café / consommation
  const cafeCur = sel(referenceMonth, "cafe");
  const cafePrev = monthsWithData.includes(prevMonth) ? sel(prevMonth, "cafe") : null;
  const cafe: MetricWithChange = {
    current: cafeCur,
    previous: cafePrev,
    changeVsPrev: variation(cafeCur, cafePrev),
  };

  // MRR = contrat récurrent global = entretien + location + café mensuel.
  const contractCur = entretienCur + locCur + cafeCur;
  const contractPrev =
    entretienPrev !== null ? entretienPrev + (locPrev ?? 0) + (cafePrev ?? 0) : null;
  const contract: MetricWithChange = {
    current: contractCur,
    previous: contractPrev,
    changeVsPrev: variation(contractCur, contractPrev),
  };

  // Nayax (B2B2C)
  const nayaxCur = sel(referenceMonth, "nayax");
  const nayaxPrev = monthsWithData.includes(prevMonth) ? sel(prevMonth, "nayax") : null;
  const nayax: MetricWithChange = {
    current: nayaxCur,
    previous: nayaxPrev,
    changeVsPrev: variation(nayaxCur, nayaxPrev),
  };

  // Café du musée
  const museeCur = sel(referenceMonth, "musee");
  const museePrev = monthsWithData.includes(prevMonth) ? sel(prevMonth, "musee") : null;
  const musee: MetricWithChange = {
    current: museeCur,
    previous: museePrev,
    changeVsPrev: variation(museeCur, museePrev),
  };

  // 2b) CSA (activité JURA) — flux distinct, hors MRR
  const csa = {
    current: sel(referenceMonth, "csa"),
    cumulYtd: sumRange(ytdStart, referenceMonth, "csa"),
  };

  // 3) One-off
  const oneoff = {
    current: sel(referenceMonth, "oneoff"),
    cumulYtd: sumRange(ytdStart, referenceMonth, "oneoff"),
  };

  // 4) CA total
  const caCur = sel(referenceMonth, "total");
  const hasLastYear = monthsWithData.some((m) => m.startsWith(String(Number(year) - 1)));
  const caTotal = {
    current: caCur,
    cumulYtd: sumRange(ytdStart, referenceMonth, "total"),
    sameMonthLastYear: monthsWithData.includes(lastYearSameMonth)
      ? sel(lastYearSameMonth, "total")
      : null,
    cumulYtdLastYear: hasLastYear ? sumRange(lastYearStart, lastYearSameMonth, "total") : null,
  };

  // 5) Clients du mois + panier moyen (sur le CA facturé, hors canal Nayax)
  const clientsThisMonth = get(referenceMonth).customers.size;
  const invoicedCur = entretienCur + locCur + cafeCur + sel(referenceMonth, "oneoff");
  const averageBasket = clientsThisMonth > 0 ? invoicedCur / clientsThisMonth : 0;

  // 6) Top clients sur 12 mois glissants (en HT)
  const windowStart = addMonths(referenceMonth, -11);
  const totalsByClient = new Map<number, number>();
  let grandTotal12 = 0;
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    if (inv.month < windowStart || inv.month > referenceMonth) continue;
    totalsByClient.set(inv.customerId, (totalsByClient.get(inv.customerId) ?? 0) + inv.amountHT);
    grandTotal12 += inv.amountHT;
  }
  const topClients: TopClient[] = [...totalsByClient.entries()]
    .map(([customerId, total]) => {
      const sharePct = grandTotal12 > 0 ? (total / grandTotal12) * 100 : 0;
      return {
        customerId,
        name: nameById.get(customerId) ?? `Client #${customerId}`,
        total,
        sharePct,
        alert: sharePct > 15,
      };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  // 7) Alertes contraction : mois de référence (dernier complet) vs mois précédent
  const lastCompleted = referenceMonth;
  const compareMonth = prevMonth;
  const CONTRACTION_FLOOR = 50;
  const contractionAlerts: ContractionAlert[] = [];
  const candidateIds = new Set(
    invoices
      .filter((i) => i.channel === "invoice" && i.month === compareMonth)
      .map((i) => i.customerId),
  );
  for (const customerId of candidateIds) {
    const from = clientMonthTotal(invoices, customerId, compareMonth);
    const to = clientMonthTotal(invoices, customerId, lastCompleted);
    if (from < CONTRACTION_FLOOR) continue;
    const dropPct = ((from - to) / from) * 100;
    if (dropPct > 20) {
      contractionAlerts.push({
        customerId,
        name: nameById.get(customerId) ?? `Client #${customerId}`,
        from,
        to,
        dropPct,
        fromMonth: compareMonth,
        toMonth: lastCompleted,
      });
    }
  }
  contractionAlerts.sort((a, b) => b.dropPct - a.dropPct);

  // 8) Nouveaux clients du mois
  const newClients: NewClient[] = [];
  for (const [customerId, firstMonth] of firstMonthById) {
    if (firstMonth === referenceMonth) {
      newClients.push({
        customerId,
        name: nameById.get(customerId) ?? `Client #${customerId}`,
        amount: clientMonthTotal(invoices, customerId, referenceMonth),
      });
    }
  }
  newClients.sort((a, b) => b.amount - a.amount);

  // Série mensuelle empilée sur 12 mois
  const monthlySeries: MonthPoint[] = [];
  for (let i = ymIndex(windowStart); i <= ymIndex(referenceMonth); i++) {
    const ym = indexToYm(i);
    monthlySeries.push({
      month: ym,
      label: shortLabel(ym),
      entretien: sel(ym, "entretien"),
      location: sel(ym, "location"),
      cafe: sel(ym, "cafe"),
      nayax: sel(ym, "nayax"),
      musee: sel(ym, "musee"),
      csa: sel(ym, "csa"),
      oneoff: sel(ym, "oneoff"),
      total: sel(ym, "total"),
    });
  }

  // Créances clientes (impayés) de l'année en cours, reste dû dissocié retard / à venir.
  const today = referenceDate.toISOString().slice(0, 10);
  const curYear = today.slice(0, 4);
  let overTTC = 0,
    overCount = 0,
    upTTC = 0,
    upCount = 0;
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    if (inv.date.slice(0, 4) !== curYear) continue; // uniquement les factures de l'année en cours
    if (inv.paid === true || inv.status === "paid") continue; // soldée (reliquat résiduel Pennylane)
    const rem = inv.remainingTTC ?? 0;
    if (rem <= 0.01) continue;
    if (inv.deadline && inv.deadline < today) {
      overTTC += rem;
      overCount++;
    } else {
      upTTC += rem;
      upCount++;
    }
  }

  return {
    referenceMonth,
    isCurrentMonthPartial,
    contract,
    entretien,
    location,
    cafe,
    nayax,
    musee,
    csa,
    oneoff,
    caTotal,
    clientsThisMonth,
    averageBasket,
    topClients,
    contractionAlerts,
    newClients,
    monthlySeries,
    receivables: {
      overdueTTC: overTTC,
      overdueCount: overCount,
      upcomingTTC: upTTC,
      upcomingCount: upCount,
    },
  };
}

function shortLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });
}

// ===========================================================================
//  Vue « clients » pour la page /clients.
// ===========================================================================
/** Typologie de contrat déduite du mix de lignes du client sur 12 mois. */
export type ClientContractType = "Loué" | "Acheté + entretien" | "Café / conso" | "One-off" | "Autre";

export interface ClientRow {
  customerId: number;
  name: string;
  total12m: number;
  dominantCategory: LineCategory;
  contractType: ClientContractType;
  trend: "up" | "down" | "stable";
  lastMonthAmount: number;
  invoiceCount12m: number;
}

function contractTypeOf(byCat: Record<LineCategory, number>): ClientContractType {
  if (byCat.location > 0) return "Loué"; // paie un loyer machine
  if (byCat.entretien > 0) return "Acheté + entretien"; // machine achetée, forfait entretien
  if (byCat.cafe > 0) return "Café / conso";
  if (byCat.oneoff > 0) return "One-off";
  return "Autre";
}

export function computeClientRows(
  invoices: Invoice[],
  referenceDate: Date = new Date(),
): ClientRow[] {
  const referenceMonth = addMonths(calendarMonth(referenceDate), -1); // dernier mois complet
  const lastCompleted = referenceMonth;
  const compareMonth = addMonths(referenceMonth, -1);
  const windowStart = addMonths(referenceMonth, -11);

  interface Acc {
    name: string;
    total12m: number;
    count12m: number;
    byCat: Record<LineCategory, number>;
    lastCompleted: number;
    compare: number;
    lastMonth: number;
  }
  const acc = new Map<number, Acc>();
  const ensure = (id: number, name: string): Acc => {
    let a = acc.get(id);
    if (!a)
      acc.set(
        id,
        (a = {
          name,
          total12m: 0,
          count12m: 0,
          byCat: { entretien: 0, location: 0, cafe: 0, oneoff: 0 },
          lastCompleted: 0,
          compare: 0,
          lastMonth: 0,
        }),
      );
    a.name = name;
    return a;
  };

  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue; // Nayax = canal, pas un client
    const a = ensure(inv.customerId, inv.customerName);
    if (inv.month >= windowStart && inv.month <= referenceMonth) {
      a.total12m += inv.amountHT;
      a.count12m += 1;
      a.byCat.entretien += inv.totals.entretien ?? 0;
      a.byCat.location += inv.totals.location;
      a.byCat.cafe += inv.totals.cafe;
      a.byCat.oneoff += inv.totals.oneoff;
    }
    if (inv.month === lastCompleted) a.lastCompleted += inv.amountHT;
    if (inv.month === compareMonth) a.compare += inv.amountHT;
    if (inv.month === referenceMonth) a.lastMonth += inv.amountHT;
  }

  const rows: ClientRow[] = [];
  for (const [customerId, a] of acc) {
    if (a.count12m === 0) continue;
    const dominantCategory = (Object.entries(a.byCat) as [LineCategory, number][]).sort(
      (x, y) => y[1] - x[1],
    )[0][0];
    let trend: ClientRow["trend"] = "stable";
    if (a.compare > 0) {
      const change = (a.lastCompleted - a.compare) / a.compare;
      if (change > 0.1) trend = "up";
      else if (change < -0.1) trend = "down";
    } else if (a.lastCompleted > 0) {
      trend = "up";
    }
    rows.push({
      customerId,
      name: a.name,
      total12m: a.total12m,
      dominantCategory,
      contractType: contractTypeOf(a.byCat),
      trend,
      lastMonthAmount: a.lastMonth,
      invoiceCount12m: a.count12m,
    });
  }
  rows.sort((a, b) => b.total12m - a.total12m);
  return rows;
}

// ===========================================================================
//  Détail des lignes one-off (ventes machines, prestations…) pour la page /one-off.
// ===========================================================================
export interface OneoffItem {
  date: string;
  month: string;
  customerName: string;
  label: string;
  amountHT: number;
}

export function computeOneoffItems(invoices: Invoice[]): OneoffItem[] {
  const items: OneoffItem[] = [];
  for (const inv of invoices) {
    if (inv.channel !== "invoice" || !inv.oneoffLines) continue;
    for (const line of inv.oneoffLines) {
      items.push({
        date: inv.date,
        month: inv.month,
        customerName: inv.customerName,
        label: line.label,
        amountHT: line.amountHT,
      });
    }
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || b.amountHT - a.amountHT);
  return items;
}

// --- Reclassement manuel des lignes douteuses (page /classer) --------------

/**
 * Applique les choix manuels aux factures : chaque ligne douteuse est comptée en
 * café par défaut ; si un choix existe, on déplace son montant HT café -> catégorie
 * choisie (et on l'ajoute au détail one-off le cas échéant). Pur et testable.
 */
export function applyLineOverrides(
  invoices: Invoice[],
  overrides: Record<string, LineCategory>,
): Invoice[] {
  if (!overrides || Object.keys(overrides).length === 0) return invoices;
  return invoices.map((inv) => {
    if (!inv.ambiguousLines?.length) return inv;
    let changed = false;
    const totals = { ...inv.totals };
    const oneoffLines = inv.oneoffLines ? [...inv.oneoffLines] : [];
    for (const al of inv.ambiguousLines) {
      const chosen = overrides[al.key];
      if (!chosen || chosen === "cafe") continue; // café = défaut
      totals.cafe -= al.amountHT;
      totals[chosen] += al.amountHT;
      if (chosen === "oneoff") oneoffLines.push({ label: al.label, amountHT: al.amountHT });
      changed = true;
    }
    if (!changed) return inv;
    return { ...inv, totals, oneoffLines: oneoffLines.length ? oneoffLines : undefined };
  });
}

export interface AmbiguousItem {
  key: string;
  date: string;
  month: string;
  customerName: string;
  label: string;
  amountHT: number;
  category: LineCategory; // choix courant (défaut : "cafe")
  resolved: boolean; // true dès qu'un choix a été enregistré (sort de « à classer »)
}

/** Liste des lignes douteuses avec leur catégorie courante, pour la page /classer. */
export function computeAmbiguousItems(
  invoices: Invoice[],
  overrides: Record<string, LineCategory>,
): AmbiguousItem[] {
  const items: AmbiguousItem[] = [];
  for (const inv of invoices) {
    if (!inv.ambiguousLines) continue;
    for (const al of inv.ambiguousLines) {
      items.push({
        key: al.key,
        date: inv.date,
        month: inv.month,
        customerName: inv.customerName,
        label: al.label,
        amountHT: al.amountHT,
        category: overrides[al.key] ?? "cafe",
        resolved: al.key in overrides,
      });
    }
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || b.amountHT - a.amountHT);
  return items;
}

// --- Ventes de machines comptant (page /machines) --------------------------

export interface MachineSaleItem {
  key: string;
  date: string;
  month: string;
  customerName: string;
  label: string;
  saleHT: number;
  costHT: number; // coût d'achat saisi (0 si non renseigné)
  marginHT: number;
}

/** Ventes de machines (modèle Jura/Evoca) NETTES par client + modèle :
 *  acompte + annulation + solde d'une même machine se regroupent en une seule ligne,
 *  pour éliminer le bruit des factures d'acompte négatives. */
export function computeMachineSaleItems(
  invoices: Invoice[],
  costs: Record<string, number> = {},
): MachineSaleItem[] {
  const groups = new Map<
    string,
    { customerId: number; customerName: string; label: string; saleHT: number; date: string; month: string; legacyCost: number }
  >();
  for (const inv of invoices) {
    if (inv.channel !== "invoice" || !inv.oneoffLines) continue;
    for (const line of inv.oneoffLines) {
      if (!MACHINE_MODEL_RE.test(line.label)) continue;
      const norm = line.label.trim().toLowerCase().replace(/\s+/g, " ");
      const gkey = `${inv.customerId}::${norm}`;
      let g = groups.get(gkey);
      if (!g)
        groups.set(gkey, (g = { customerId: inv.customerId, customerName: inv.customerName, label: line.label, saleHT: 0, date: inv.date, month: inv.month, legacyCost: 0 }));
      g.saleHT += line.amountHT;
      // Reprise des saisies faites sous l'ancienne clé (facture::libellé::montant).
      const legacyKey = `${inv.id}::${line.label}::${Math.round(line.amountHT)}`;
      if (costs[legacyKey]) g.legacyCost = Math.max(g.legacyCost, costs[legacyKey]);
      if (inv.date >= g.date) {
        g.date = inv.date;
        g.month = inv.month;
        g.label = line.label; // libellé de la facture la plus récente (le solde)
      }
    }
  }
  const items: MachineSaleItem[] = [];
  for (const [gkey, g] of groups) {
    if (g.saleHT <= 1) continue; // acompte entièrement annulé / net nul : on ignore
    const key = `m::${gkey}`;
    const costHT = costs[key] ?? g.legacyCost; // nouvelle clé sinon reprise de l'ancienne
    items.push({
      key,
      date: g.date,
      month: g.month,
      customerName: g.customerName,
      label: g.label,
      saleHT: Math.round(g.saleHT * 100) / 100,
      costHT,
      marginHT: Math.round((g.saleHT - costHT) * 100) / 100,
    });
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || b.saleHT - a.saleHT);
  return items;
}

/** Coût des ventes machines comptant par mois (pour l'EBITDA). */
export function machineCogsByMonth(items: MachineSaleItem[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of items) out[it.month] = (out[it.month] ?? 0) + it.costHT;
  return out;
}

// --- Impayés / créances clientes (page /impayes) ---------------------------

export interface ReceivableItem {
  id: number;
  date: string;
  deadline: string | null;
  customerName: string;
  amountTTC: number;
  remainingTTC: number;
  remainingHT: number;
  overdue: boolean;
  daysLate: number;
}

/** Factures émises avec un reste dû (> 0) : retards d'abord, échéance la plus ancienne. */
export function computeReceivableItems(
  invoices: Invoice[],
  referenceDate: Date = new Date(),
): ReceivableItem[] {
  const today = referenceDate.toISOString().slice(0, 10);
  const year = today.slice(0, 4);
  const items: ReceivableItem[] = [];
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    if (inv.date.slice(0, 4) !== year) continue; // uniquement les factures de l'année en cours
    if (inv.paid === true || inv.status === "paid") continue; // soldée (reliquat résiduel Pennylane)
    const rem = inv.remainingTTC ?? 0;
    if (rem <= 0.01) continue;
    const overdue = Boolean(inv.deadline && inv.deadline < today);
    const daysLate =
      overdue && inv.deadline
        ? Math.floor((Date.parse(today) - Date.parse(inv.deadline)) / 86_400_000)
        : 0;
    items.push({
      id: inv.id,
      date: inv.date,
      deadline: inv.deadline ?? null,
      customerName: inv.customerName,
      amountTTC: inv.amountTTC,
      remainingTTC: rem,
      remainingHT: inv.remainingHT ?? 0,
      overdue,
      daysLate,
    });
  }
  items.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) || (a.deadline ?? "").localeCompare(b.deadline ?? ""),
  );
  return items;
}

import type { Invoice } from "./types";

// ===========================================================================
//  Abonnements actifs = clients facturés en RÉCURRENT (entretien + location + café)
//  sur le mois. Pennylane n'expose pas d'objet « abonnement » via l'API : on le
//  reconstitue à partir de ce qui est réellement facturé. Pur et testable.
// ===========================================================================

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

export interface SubscriptionPoint {
  month: string;
  label: string;
  active: number; // nb d'abonnements actifs
  mrr: number; // MRR récurrent total du mois
  added: number; // nouveaux abonnements vs mois précédent
  lost: number; // abonnements perdus vs mois précédent
  net: number; // solde net (added − lost)
}
export interface ActiveSubscription {
  customerId: number;
  name: string;
  mrr: number;
  entretien: number;
  location: number;
  cafe: number;
  since: string; // 1er mois d'abonnement (récurrent)
}
export interface SubscriptionsData {
  referenceMonth: string;
  activeNow: number;
  mrrNow: number;
  addedLastMonth: number;
  lostLastMonth: number;
  netLastMonth: number;
  series: SubscriptionPoint[]; // 12 mois
  list: ActiveSubscription[]; // abonnements actifs au mois de référence
}

export function computeSubscriptions(
  invoices: Invoice[],
  referenceDate: Date = new Date(),
): SubscriptionsData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);

  // MRR récurrent par client / mois + ventilation, et 1er mois d'abonnement.
  const byClient = new Map<
    number,
    { name: string; months: Map<string, { e: number; l: number; c: number }>; since: string }
  >();
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    const e = inv.totals.entretien ?? 0;
    const l = inv.totals.location ?? 0;
    const c = inv.totals.cafe ?? 0;
    if (e + l + c === 0) continue;
    let entry = byClient.get(inv.customerId);
    if (!entry) byClient.set(inv.customerId, (entry = { name: inv.customerName, months: new Map(), since: inv.month }));
    entry.name = inv.customerName;
    if (inv.month < entry.since) entry.since = inv.month;
    const mm = entry.months.get(inv.month) ?? { e: 0, l: 0, c: 0 };
    mm.e += e;
    mm.l += l;
    mm.c += c;
    entry.months.set(inv.month, mm);
  }

  const activeSet = (ym: string): Set<number> => {
    const s = new Set<number>();
    for (const [id, e] of byClient) {
      const m = e.months.get(ym);
      if (m && m.e + m.l + m.c > 0) s.add(id);
    }
    return s;
  };

  const series: SubscriptionPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const ym = addMonths(referenceMonth, -i);
    const prev = addMonths(ym, -1);
    const cur = activeSet(ym);
    const before = activeSet(prev);
    let added = 0;
    let lost = 0;
    for (const id of cur) if (!before.has(id)) added += 1;
    for (const id of before) if (!cur.has(id)) lost += 1;
    let mrr = 0;
    for (const id of cur) {
      const m = byClient.get(id)!.months.get(ym)!;
      mrr += m.e + m.l + m.c;
    }
    series.push({ month: ym, label: shortLabel(ym), active: cur.size, mrr, added, lost, net: added - lost });
  }

  const list: ActiveSubscription[] = [];
  for (const [id, e] of byClient) {
    const m = e.months.get(referenceMonth);
    if (!m || m.e + m.l + m.c <= 0) continue;
    list.push({
      customerId: id,
      name: e.name,
      mrr: m.e + m.l + m.c,
      entretien: m.e,
      location: m.l,
      cafe: m.c,
      since: e.since,
    });
  }
  list.sort((a, b) => b.mrr - a.mrr);

  const last = series[series.length - 1];
  return {
    referenceMonth,
    activeNow: last?.active ?? 0,
    mrrNow: last?.mrr ?? 0,
    addedLastMonth: last?.added ?? 0,
    lostLastMonth: last?.lost ?? 0,
    netLastMonth: last?.net ?? 0,
    series,
    list,
  };
}

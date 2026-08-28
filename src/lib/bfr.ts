import type { Invoice, SupplierInvoice } from "./types";

// ===========================================================================
//  BFR (besoin en fonds de roulement) = encours clients + stock − encours
//  fournisseurs, restreint à l'année en cours (les créances passées sont
//  irrécouvrables). Le stock vient de l'app Lovable (Supabase, vue
//  stock_valuation). BFR en jours de CA = BFR / CA TTC 12 mois × 365.
// ===========================================================================

function calMonth(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export interface BfrData {
  encoursClients: number; // créances clients TTC non payées
  encoursFournisseurs: number; // dettes fournisseurs TTC non payées
  stockHT: number; // valeur du stock (Lovable)
  stockKnown: boolean;
  bfr: number; // encours clients + stock − encours fournisseurs
  caTTC12m: number;
  bfrDays: number | null; // BFR en jours de CA
}

export function computeBFR(
  invoices: Invoice[],
  supplierInvoices: SupplierInvoice[],
  stockHT: number,
  referenceDate: Date = new Date(),
): BfrData {
  const referenceMonth = addMonths(calMonth(referenceDate), -1);
  const from12 = addMonths(referenceMonth, -11);
  const year = referenceMonth.slice(0, 4);

  let encoursClients = 0;
  let caTTC12m = 0;
  for (const inv of invoices) {
    if (inv.channel !== "invoice") continue;
    // BFR centré sur l'année en cours : les créances des années passées sont
    // irrécouvrables (on n'y touche plus) et fausseraient le besoin réel. On
    // exclut aussi les factures soldées à reliquat résiduel Pennylane (avoirs,
    // lettrage) marquées payées.
    const settled = inv.paid === true || inv.status === "paid";
    if (!settled && inv.month.slice(0, 4) === year) encoursClients += Math.max(0, inv.remainingTTC ?? 0);
    if (inv.month >= from12 && inv.month <= referenceMonth) caTTC12m += inv.amountTTC;
  }
  const encoursFournisseurs = supplierInvoices.reduce(
    (a, s) =>
      a + (s.paid !== true && (s.month ?? "").slice(0, 4) === year ? Math.max(0, s.remainingTTC ?? 0) : 0),
    0,
  );

  const bfr = encoursClients + stockHT - encoursFournisseurs;
  return {
    encoursClients,
    encoursFournisseurs,
    stockHT,
    stockKnown: stockHT > 0,
    bfr,
    caTTC12m,
    bfrDays: caTTC12m > 0 ? (bfr / caTTC12m) * 365 : null,
  };
}

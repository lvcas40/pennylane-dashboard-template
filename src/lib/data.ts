import "server-only";
import { fetchInvoices } from "./pennylane";
import type { CashflowSnapshot, Invoice, SupplierInvoice } from "./types";
import snapshot from "@/data/invoices.json";
import supplierSnapshot from "@/data/suppliers.json";
import cashflowSnapshot from "@/data/cashflow.json";
import stockSnapshot from "@/data/stock.json";

/** Tag de cache (repli live). Le bouton « Actualiser » l'invalide. */
export const PENNYLANE_CACHE_TAG = "pennylane";

const snap = snapshot as { generatedAt: string | null; invoices: Invoice[] };

/** Date de génération de l'instantané (pour afficher la fraîcheur des données). */
export function getGeneratedAt(): string | null {
  return snap.generatedAt;
}

// Source des données : l'instantané committé (src/data/invoices.json), généré par
// `npm run snapshot`. Instantané => aucun appel Pennylane au runtime (compatible
// Vercel Hobby, pas de 429). En local sans instantané, on retombe sur un fetch live.
const TTL_MS = 60 * 60 * 24 * 1000;
let memo: { at: number; data: Invoice[] } | null = null;

export async function getInvoices(): Promise<Invoice[]> {
  if (snap.invoices && snap.invoices.length > 0) return snap.invoices;
  // Repli (dev / avant le 1er snapshot) : récupération en direct.
  if (memo && Date.now() - memo.at < TTL_MS) return memo.data;
  const data = await fetchInvoices();
  memo = { at: Date.now(), data };
  return data;
}

/** Vide le mémo du repli live (utilisé par /api/refresh). */
export function clearInvoicesMemo(): void {
  memo = null;
}

// --- Factures fournisseurs (charges), depuis l'instantané committé ---------
const supSnap = supplierSnapshot as {
  generatedAt: string | null;
  supplierInvoices: SupplierInvoice[];
};

export function getSupplierInvoices(): SupplierInvoice[] {
  return supSnap.supplierInvoices ?? [];
}

// --- Trésorerie (soldes + flux mensuels), depuis l'instantané committé -----
export function getCashflow(): CashflowSnapshot {
  const c = cashflowSnapshot as Partial<CashflowSnapshot>;
  return {
    consolidatedBalance: c.consolidatedBalance ?? 0,
    accounts: c.accounts ?? [],
    monthly: c.monthly ?? [],
    associateCandidates: c.associateCandidates ?? [],
  };
}

// --- Stock (app Lovable / Supabase), depuis l'instantané committé -----------
export interface StockSnapshot {
  generatedAt: string | null;
  totalHT: number;
  count: number;
  byCategory: { category: string; value: number }[];
  museumStockHT: number;
}
export function getStock(): StockSnapshot {
  const s = stockSnapshot as Partial<StockSnapshot>;
  return {
    generatedAt: s.generatedAt ?? null,
    totalHT: s.totalHT ?? 0,
    count: s.count ?? 0,
    byCategory: s.byCategory ?? [],
    museumStockHT: s.museumStockHT ?? 0,
  };
}

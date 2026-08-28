import "server-only";
import { getInvoices } from "./data";
import { getLineOverrides } from "./kv";
import { applyLineOverrides } from "./kpis";
import type { Invoice } from "./types";
import csaClients from "@/data/csa-clients.json";

// Clients dont l'activité est de la CSA (ex. JURA nous paye) : leur récurrent est
// basculé dans un flux « csa » distinct — hors MRR, abonnements et churn.
const CSA_IDS = new Set(Object.keys(csaClients as Record<string, string>).map(Number));

function reclassifyCsa(invoices: Invoice[]): Invoice[] {
  if (CSA_IDS.size === 0) return invoices;
  return invoices.map((inv) => {
    if (inv.channel !== "invoice" || !CSA_IDS.has(inv.customerId)) return inv;
    const t = inv.totals;
    // Toute l'activité du client (récurrent ET one-off) est de la CSA.
    const csa = (t.csa ?? 0) + t.entretien + t.location + t.cafe + t.oneoff;
    if (csa === 0) return inv;
    return {
      ...inv,
      totals: { ...t, entretien: 0, location: 0, cafe: 0, oneoff: 0, csa },
      oneoffLines: [],
    };
  });
}

export type LoadResult =
  | { status: "ok"; invoices: Invoice[] }
  | { status: "error"; message: string };

/** Charge les factures (cache 24 h) et les classe. Ne jette jamais : renvoie une erreur lisible. */
export async function loadClassifiedInvoices(): Promise<LoadResult> {
  const token = process.env.PENNYLANE_API_TOKEN;
  if (!token || token.startsWith("colle_")) {
    return {
      status: "error",
      message:
        "La clé API Pennylane n'est pas configurée. Renseigne PENNYLANE_API_TOKEN dans .env.local (local) ou dans Vercel (production).",
    };
  }
  try {
    const [invoices, overrides] = await Promise.all([getInvoices(), getLineOverrides()]);
    return { status: "ok", invoices: reclassifyCsa(applyLineOverrides(invoices, overrides)) };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur inconnue lors du chargement.";
    return { status: "error", message };
  }
}

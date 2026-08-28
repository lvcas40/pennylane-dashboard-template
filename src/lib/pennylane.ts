import "server-only";
// ^ Garantit que ce fichier ne peut JAMAIS être importé côté navigateur.

import type {
  Invoice,
  InvoiceLine,
  RawPennylaneLine,
  RawPennylaneInvoiceSummary,
} from "./types";
import { classifyLine, computeInvoiceTotals } from "./classify";

const API_BASE = "https://app.pennylane.com/api/external/v2";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Variable d'environnement manquante : ${name}. ` +
        `Renseigne-la dans .env.local (local) ou dans Vercel (production).`,
    );
  }
  return value;
}

function authHeaders(): HeadersInit {
  return {
    Authorization: `Bearer ${requireEnv("PENNYLANE_API_TOKEN")}`,
    Accept: "application/json",
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET JSON avec relances en cas de 429 (rate limit) / erreur serveur transitoire. */
async function getJson<T>(path: string, attempt = 0): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: authHeaders(),
    // Cache Next 7 jours par URL (persisté sur Vercel) : une reconstruction de
    // l'agrégat ne re-télécharge pas tout, seules les nouvelles factures le sont.
    // Le tag permet au bouton « Actualiser » de tout rafraîchir.
    next: { revalidate: 60 * 60 * 24 * 7, tags: ["pennylane"] },
  });
  if (res.status === 429 || res.status >= 500) {
    if (attempt < 10) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000 + 250
          : Math.min(600 * 2 ** attempt, 15000);
      await sleep(wait);
      return getJson<T>(path, attempt + 1);
    }
  }
  if (!res.ok) {
    throw new Error(
      `Erreur Pennylane (${res.status}) sur ${path.split("?")[0]}. ` +
        `Vérifie le token et ses droits (scopes readonly).`,
    );
  }
  return (await res.json()) as T;
}

/** Récupère toutes les pages de la liste des factures (pagination par curseur). */
async function fetchInvoiceSummaries(): Promise<RawPennylaneInvoiceSummary[]> {
  const items: RawPennylaneInvoiceSummary[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 200; page++) {
    const qs = new URLSearchParams({ limit: "100" });
    if (cursor) qs.set("cursor", cursor);
    const data = await getJson<{
      items?: RawPennylaneInvoiceSummary[];
      has_more?: boolean;
      next_cursor?: string | null;
    }>(`/customer_invoices?${qs.toString()}`);
    if (Array.isArray(data.items)) items.push(...data.items);
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }
  return items;
}

interface CursorPage<T> {
  items?: T[];
  has_more?: boolean;
  next_cursor?: string | null;
}

/** Pagination générique par curseur pour n'importe quelle collection v2. */
async function fetchAllPages<T>(basePath: string): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 200; page++) {
    const sep = basePath.includes("?") ? "&" : "?";
    const cursorPart: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
    const data: CursorPage<T> = await getJson<CursorPage<T>>(
      `${basePath}${sep}limit=100${cursorPart}`,
    );
    if (Array.isArray(data.items)) items.push(...data.items);
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }
  return items;
}

/** Exécute `task` sur chaque élément avec une concurrence limitée. */
async function mapPool<I, T>(items: I[], concurrency: number, task: (item: I) => Promise<T>) {
  const results: T[] = [];
  let index = 0;
  async function worker() {
    while (index < items.length) {
      results.push(await task(items[index++]));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

function nameFromLabel(label: string | null | undefined): string {
  if (!label) return "Client inconnu";
  return label
    .replace(/^(Facture|Avoir)\s+/i, "")
    .replace(/\s*-\s*F-\d{4}-\d{2}.*$/i, "")
    .replace(/\s*\(label généré\)\s*$/i, "")
    .trim();
}

/** Table id -> nom de client (le nom n'est pas dans les factures). */
async function fetchCustomerNames(): Promise<Map<number, string>> {
  const customers = await fetchAllPages<{
    id: number;
    name?: string | null;
    company_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
  }>("/customers");
  const map = new Map<number, string>();
  for (const c of customers) {
    const name =
      c.name ||
      c.company_name ||
      [c.first_name, c.last_name].filter(Boolean).join(" ") ||
      `Client #${c.id}`;
    map.set(c.id, name.trim());
  }
  return map;
}

/** Convertit une ligne brute en ligne normalisée + classée (HT = TTC - TVA). */
function toInvoiceLine(raw: RawPennylaneLine): InvoiceLine {
  const ttc = Number.parseFloat(raw.amount ?? "0");
  const tax = Number.parseFloat(raw.tax ?? "0");
  const ht = ttc - tax;
  return {
    label: raw.label ?? "",
    unit: raw.unit ?? "",
    amountTTC: ttc,
    amountHT: ht,
    vatRate: raw.vat_rate ?? "",
    category: classifyLine(raw.label ?? "", raw.unit ?? "", ht),
  };
}

/** Statuts de facture à exclure (non comptabilisés). */
const EXCLUDED_STATUSES = new Set(["archived", "cancelled", "canceled", "draft"]);

/** Liste des factures retenues (depuis DATA_START_DATE, hors archivées / 0 €). */
async function keptInvoiceSummaries(): Promise<RawPennylaneInvoiceSummary[]> {
  const startDate = process.env.DATA_START_DATE ?? "2024-01-15";
  const summaries = await fetchInvoiceSummaries();
  return summaries.filter((s) => {
    if (!s.date || s.date.slice(0, 10) < startDate) return false;
    if (EXCLUDED_STATUSES.has((s.status ?? "").toLowerCase())) return false;
    const amount = Number.parseFloat(s.amount ?? "0");
    return Number.isFinite(amount) && amount !== 0;
  });
}

/**
 * Récupère toutes les factures depuis DATA_START_DATE, AVEC leurs lignes.
 * La liste donne l'entête ; les lignes sont une sous-ressource (1 appel / facture).
 */
export async function fetchInvoices(): Promise<Invoice[]> {
  const [kept, names] = await Promise.all([keptInvoiceSummaries(), fetchCustomerNames()]);

  // Concurrence modérée pour rester sous le rate limit Pennylane.
  const invoices = await mapPool(kept, 3, async (s): Promise<Invoice> => {
    const lines = (
      await fetchAllPages<RawPennylaneLine>(`/customer_invoices/${s.id}/invoice_lines`)
    ).map(toInvoiceLine);
    const date = (s.date as string).slice(0, 10);
    const customerId = s.customer?.id ?? 0;
    const customerName = names.get(customerId) || nameFromLabel(s.label);
    const totals = computeInvoiceTotals(customerName, lines);
    return {
      id: s.id,
      customerId,
      customerName,
      date,
      month: date.slice(0, 7),
      day: Number.parseInt(date.slice(8, 10), 10),
      amountTTC: Number.parseFloat(s.amount ?? "0"),
      amountHT: totals.total,
      currency: s.currency || "EUR",
      label: s.label ?? "",
      status: s.status ?? null,
      totals,
      channel: "invoice",
      oneoffLines: lines
        .filter((l) => l.category === "oneoff")
        .map((l) => ({ label: l.label, amountHT: l.amountHT })),
    };
  });

  return invoices.sort((a, b) => a.date.localeCompare(b.date));
}

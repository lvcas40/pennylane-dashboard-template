// Génère un instantané des données Pennylane dans src/data/invoices.json.
// À lancer en LOCAL (pas de limite de temps) : `npm run snapshot`
// puis committer + pousser pour mettre à jour la prod Vercel.
//
// ⚠️ La classification ci-dessous doit rester en phase avec src/lib/classify.ts.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const API_BASE = "https://app.pennylane.com/api/external/v2";

// --- Lecture de .env.local -----------------------------------------------
const env = Object.fromEntries(
  readFileSync(join(ROOT, ".env.local"), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const TOKEN = env.PENNYLANE_API_TOKEN;
const START_DATE = env.DATA_START_DATE || "2024-01-15";
// Le café du musée a démarré fin mai 2026 : on ignore les paiements CB antérieurs (bruit).
const MUSEE_START = "2026-05-01";
if (!TOKEN || TOKEN.startsWith("colle_")) {
  console.error("PENNYLANE_API_TOKEN manquant dans .env.local");
  process.exit(1);
}

// --- Classification (copie de src/lib/classify.ts) -----------------------
const ENTRETIEN_RE = /service cena|entretien de la machine/i;
const SALE_THRESHOLD = 900; // au-dessus = vente ponctuelle, en dessous = loyer mensuel
const MACHINE_MODEL_RE =
  /\b(giga|we\d|w\d|x\d{1,2}|e\d|z\d{1,2}|d\d|j\d|s\d|f\d|c\d|g\d{3}|ena|krea|evoca|kometa)\b|dark inox|piano black|gamme professionnelle/i;
const ONEOFF_LABEL_RE =
  /\bvente\b|financement|installation|acompte|intervention|prestation|mise en service|frais de mise|d[eé]placement|reprise|\bcsa\b|formation|maintenance|r[eé]paration|\bevent\b|év[eè]nementiel/i;

function classifyLine(label, unit, amountHT) {
  const l = (label ?? "").toLowerCase();
  const u = (unit ?? "").toLowerCase();
  if (ENTRETIEN_RE.test(l)) return "entretien";
  if (/machine/.test(u)) return Math.abs(amountHT) > SALE_THRESHOLD ? "oneoff" : "location";
  if (Math.abs(amountHT) > 0.01 && ONEOFF_LABEL_RE.test(l)) return "oneoff";
  if (Math.abs(amountHT) > SALE_THRESHOLD && MACHINE_MODEL_RE.test(l)) return "oneoff";
  return "cafe";
}

const overrides = JSON.parse(readFileSync(join(ROOT, "src/lib/overrides.json"), "utf8"));
const overrideByName = new Map(
  Object.entries(overrides.byCustomerName ?? {})
    .filter(([k, v]) => !k.startsWith("_") && ["entretien", "location", "cafe", "oneoff"].includes(v))
    .map(([k, v]) => [k.trim().toLowerCase(), v]),
);

// --- Classification des charges (copie de src/lib/classify-charges.ts) ----
const MACHINE_SUPPLIER_RE = /jura|evoca/i;
const CAPEX_THRESHOLD = 1000;
const FIXED_RE = /i2mp|applic\s*syst|pennylane|altair|credit\s*mutuel|cr[eé]dit\s*mutuel/i;
const VARIABLE_RE =
  /torr[eé]f|orle\s*cash|letourville|covifruit|mag'?\s*plus|silodis|promocash|caf[eé]|\blait\b|consommable|pi[eè]ce/i;
const MUSEUM_SUPPLIER_RE = /silodis|promocash/i;
const NAYAX_FEES_RE = /nayax/i;
const TPE_HARDWARE_RE = /groupement technique|\bg\.?t\.?i\b/i;
const FEES_RE = /management\s*fee|honoraires?\s+de\s+gestion|fees\s+de\s+gestion|frais\s+de\s+gestion|redevance\s+de\s+gestion/i;
function classifyCharge(supplierName, amountHT) {
  const s = (supplierName ?? "").toLowerCase();
  const ht = Math.abs(amountHT);
  if (FEES_RE.test(s)) return "fees"; // management fees des fondateurs (isolées)
  if (MACHINE_SUPPLIER_RE.test(s)) return ht > CAPEX_THRESHOLD ? "capex" : "variable";
  if (TPE_HARDWARE_RE.test(s)) return "capex"; // boîtiers TPE Nayax (via GTI) intégrés aux machines
  if (NAYAX_FEES_RE.test(s)) return "fixed"; // abonnement / commissions Nayax
  if (FIXED_RE.test(s)) return "fixed";
  if (VARIABLE_RE.test(s)) return "variable";
  return "other";
}
// Mapping tag analytique Pennylane -> nature (copie de src/lib/classify-charges.ts).
const TAG_FIXED_RE = /loyer|bureau|finance|\bcompta\b|comptab|banc|assurance|abonnement|logiciel|t[ée]l[ée]com|internet|honoraire/i;
const TAG_VARIABLE_RE = /caf[eé]|consommable|recyclage|accessoire|logistique|\bcsa\b|denr[ée]e|\blait\b|torr[eé]f|emballage|fourniture/i;
const TAG_CAPEX_RE = /immobilisation|mat[ée]riel de production/i;
function categoryFromTag(tag) {
  if (!tag) return null;
  const t = tag.replace(/revenus?\s+caf[eé] du mus[ée]e/gi, "");
  if (FEES_RE.test(t) || /management/i.test(t)) return "fees";
  if (TAG_CAPEX_RE.test(t)) return "capex";
  if (TAG_FIXED_RE.test(t)) return "fixed";
  if (TAG_VARIABLE_RE.test(t)) return "variable";
  return null;
}
const overrideSupplier = new Map(
  Object.entries(overrides.bySupplierName ?? {})
    .filter(([k, v]) => !k.startsWith("_") && ["capex", "variable", "fixed", "other"].includes(v))
    .map(([k, v]) => [k.trim().toLowerCase(), v]),
);

// --- Réseau (patient face au rate limit, pas de limite de temps ici) -----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(path, attempt = 0) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" },
    });
  } catch (e) {
    // Coupure réseau transitoire (EHOSTUNREACH, ECONNRESET…) : on réessaie.
    if (attempt < 15) {
      await sleep(Math.min(1000 * 2 ** attempt, 20000));
      return getJson(path, attempt + 1);
    }
    throw e;
  }
  if (res.status === 429 || res.status >= 500) {
    if (attempt < 15) {
      const ra = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 + 300 : Math.min(1000 * 2 ** attempt, 20000));
      return getJson(path, attempt + 1);
    }
  }
  if (!res.ok) throw new Error(`Pennylane ${res.status} sur ${path.split("?")[0]}`);
  return res.json();
}
async function fetchAllPages(basePath) {
  const items = [];
  let cursor = null;
  for (let p = 0; p < 300; p++) {
    const sep = basePath.includes("?") ? "&" : "?";
    const url = `${basePath}${sep}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const d = await getJson(url);
    if (Array.isArray(d.items)) items.push(...d.items);
    if (!d.has_more || !d.next_cursor) break;
    cursor = d.next_cursor;
  }
  return items;
}
async function mapPool(items, concurrency, task) {
  const out = [];
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await task(items[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}

function nameFromLabel(label) {
  if (!label) return "Client inconnu";
  return label
    .replace(/^(Facture|Avoir)\s+/i, "")
    .replace(/\s*-\s*F-\d{4}-\d{2}.*$/i, "")
    .replace(/\s*\(label généré\)\s*$/i, "")
    .trim();
}

const EXCLUDED = new Set(["archived", "cancelled", "canceled", "draft"]);

// --- Programme principal --------------------------------------------------
console.log("Snapshot Pennylane → src/data/invoices.json");
console.log("Récupération de la liste des factures et des clients…");
const [summaries, customers] = await Promise.all([
  fetchAllPages("/customer_invoices"),
  fetchAllPages("/customers"),
]);
const names = new Map(
  customers.map((c) => [
    c.id,
    (c.name || c.company_name || [c.first_name, c.last_name].filter(Boolean).join(" ") || `Client #${c.id}`).trim(),
  ]),
);

const kept = summaries.filter((s) => {
  if (!s.date || s.date.slice(0, 10) < START_DATE) return false;
  if (EXCLUDED.has((s.status ?? "").toLowerCase())) return false;
  const a = Number.parseFloat(s.amount ?? "0");
  return Number.isFinite(a) && a !== 0;
});
console.log(`${kept.length} factures à traiter (lignes)…`);

let done = 0;
const invoiceRecords = await mapPool(kept, 3, async (s) => {
  const customerId = s.customer?.id ?? 0;
  const customerName = names.get(customerId) || nameFromLabel(s.label);
  // Anti-doublon : le revenu Nayax vient des virements (transactions), pas des factures.
  if (/nayax/i.test(customerName) || /nayax/i.test(s.label ?? "")) return null;
  const rawLines = await fetchAllPages(`/customer_invoices/${s.id}/invoice_lines`);
  const forced = overrideByName.get(customerName.trim().toLowerCase());
  const totals = { entretien: 0, location: 0, cafe: 0, oneoff: 0, nayax: 0, musee: 0, total: 0 };
  const oneoffLines = [];
  const ambiguousLines = [];
  for (const raw of rawLines) {
    const ttc = Number.parseFloat(raw.amount ?? "0");
    const ht = ttc - Number.parseFloat(raw.tax ?? "0");
    const cat = forced ?? classifyLine(raw.label ?? "", raw.unit ?? "", ht);
    totals[cat] += ht;
    totals.total += ht;
    const htR = Math.round(ht * 100) / 100;
    if (cat === "oneoff") oneoffLines.push({ label: raw.label ?? "", amountHT: htR });
    // Doute : modèle de machine, montant moyen (100–900 €), classé café par défaut.
    // Ni un vrai loyer "Machine", ni une vente évidente (>900) : à trancher à la main.
    if (!forced && cat === "cafe" && ht > 100 && ht <= SALE_THRESHOLD && MACHINE_MODEL_RE.test(raw.label ?? "")) {
      ambiguousLines.push({ key: `${s.id}::${raw.label ?? ""}::${Math.round(ht)}`, label: raw.label ?? "", amountHT: htR });
    }
  }
  const date = s.date.slice(0, 10);
  if (++done % 50 === 0) console.log(`  ${done}/${kept.length}`);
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
    paid: Boolean(s.paid),
    deadline: s.deadline ?? null,
    remainingHT: Math.round(Number.parseFloat(s.remaining_amount_without_tax ?? "0") * 100) / 100 || 0,
    remainingTTC: Math.round(Number.parseFloat(s.remaining_amount_with_tax ?? "0") * 100) / 100 || 0,
    oneoffLines: oneoffLines.length ? oneoffLines : undefined,
    ambiguousLines: ambiguousLines.length ? ambiguousLines : undefined,
  };
});

// --- Canaux hors factures : Nayax (virements, TVA 5,5%) + Café musée (encaissements CB, brut) ---
console.log("Récupération des transactions (cashflow + Nayax + café musée)…");
const nayaxRecords = [];
const museeByMonth = {}; // café musée : agrégé par mois (1500+ petits paiements CB)
const cashflowByMonth = {}; // { "2026-07": { inflow, outflow } } — flux bancaires réels (TTC)
// Virements SORTANTS candidats à un remboursement de compte courant d'associé
// (libellé contenant un nom d'associé / « compte courant » / CCA), à rapprocher à la main.
const CCA_CANDIDATE_RE = /compte\s*courant|\bc\.?c\.?a\.?\b|associ[ée]/i;
const associateCandidates = [];
let txCursor = null;
for (let p = 0; p < 400; p++) {
  const url = `/transactions?limit=100${txCursor ? `&cursor=${encodeURIComponent(txCursor)}` : ""}`;
  const d = await getJson(url);
  const items = d.items ?? [];
  for (const t of items) {
    const label = t.label ?? "";
    const amount = Number.parseFloat(t.amount ?? "0");
    const date = (t.date ?? "").slice(0, 10);
    if (!date || date < START_DATE || !Number.isFinite(amount)) continue;
    // Flux bancaires réels : encaissements (montant > 0) vs décaissements (montant < 0).
    const cf = (cashflowByMonth[date.slice(0, 7)] ??= { inflow: 0, outflow: 0 });
    if (amount >= 0) cf.inflow += amount;
    else cf.outflow += -amount;
    // Décaissements candidats CCA (virements sortants vers un associé).
    if (amount < 0 && CCA_CANDIDATE_RE.test(label)) {
      associateCandidates.push({ id: t.id, date, amount: Math.round(-amount * 100) / 100, label });
    }
    if (amount <= 0) continue; // le reste (Nayax / café musée) ne concerne que les entrées
    if (/nayax/i.test(label)) {
      const ht = amount / 1.055; // Nayax : TVA 5,5%
      nayaxRecords.push({
        id: t.id,
        customerId: -1,
        customerName: "Nayax (B2B2C)",
        date,
        month: date.slice(0, 7),
        day: Number.parseInt(date.slice(8, 10), 10),
        amountTTC: amount,
        amountHT: ht,
        currency: t.currency || "EUR",
        label,
        status: null,
        totals: { entretien: 0, location: 0, cafe: 0, oneoff: 0, nayax: ht, musee: 0, total: ht },
        channel: "nayax",
      });
    } else if (/paiement cb|\bvrst\b/i.test(label) && date >= MUSEE_START) {
      // Café du musée (brut) : « Paiement CB » (carte) + « VRST REF … » (versements d'espèces),
      // tous deux catégorisés « Revenus Café du musée » dans Pennylane.
      const m = date.slice(0, 7);
      museeByMonth[m] = (museeByMonth[m] ?? 0) + amount;
    }
  }
  const last = items[items.length - 1];
  if (!d.has_more || !d.next_cursor || (last && (last.date ?? "") < START_DATE)) break;
  txCursor = d.next_cursor;
}

// Le café du musée facture en TVA 5,5 % : on ramène les encaissements TTC en HT
// (comparable aux charges HT ; la TVA collectée n'est pas de la marge).
const MUSEE_VAT = 1.055;
const museeRecords = Object.entries(museeByMonth).map(([m, sum]) => {
  const ht = Math.round((sum / MUSEE_VAT) * 100) / 100;
  return {
    id: Number("99" + m.replace("-", "")),
    customerId: -2,
    customerName: "Café du musée",
    date: `${m}-01`,
    month: m,
    day: 1,
    amountTTC: sum,
    amountHT: ht,
    currency: "EUR",
    label: "Encaissements café du musée (HT, TVA 5,5 %)",
    status: null,
    totals: { entretien: 0, location: 0, cafe: 0, oneoff: 0, nayax: 0, musee: ht, total: ht },
    channel: "musee",
  };
});
console.log(
  `  ${nayaxRecords.length} virements Nayax (${Math.round(nayaxRecords.reduce((s, r) => s + r.amountHT, 0))} € HT) · ` +
    `café musée ${Math.round(museeRecords.reduce((s, r) => s + r.amountHT, 0))} € sur ${museeRecords.length} mois`,
);

const invoices = [...invoiceRecords.filter(Boolean), ...nayaxRecords, ...museeRecords].sort((a, b) =>
  a.date.localeCompare(b.date),
);

const generatedAt = new Date().toISOString();
mkdirSync(join(ROOT, "src/data"), { recursive: true });
writeFileSync(
  join(ROOT, "src/data/invoices.json"),
  JSON.stringify({ generatedAt, invoices }, null, 0),
);
console.log(`✅ ${invoices.length} factures écrites dans src/data/invoices.json (${generatedAt}).`);

// --- Factures FOURNISSEURS (charges) -------------------------------------
console.log("Récupération des factures fournisseurs et des fournisseurs…");
const [supSummaries, suppliers] = await Promise.all([
  fetchAllPages("/supplier_invoices"),
  fetchAllPages("/suppliers"),
]);
const supNames = new Map(
  suppliers.map((s) => [
    s.id,
    (s.name || s.company_name || [s.first_name, s.last_name].filter(Boolean).join(" ") || `Fournisseur #${s.id}`).trim(),
  ]),
);
// Corrections de date manuelles : conso d'un mois facturée le mois suivant, à rattacher
// au bon mois pour la renta (comptable). Clé = id facture Pennylane -> date corrigée.
const SUPPLIER_DATE_OVERRIDES = new Map([
  // ["<id_facture_pennylane>", "2026-07-31"], // exemple : conso de juillet facturée en août
]);

const supplierInvoices = supSummaries
  .filter((s) => s.date && s.date.slice(0, 10) >= START_DATE && !s.archived_at)
  .map((s) => {
    const supplierId = s.supplier?.id ?? 0;
    const supplierName = supNames.get(supplierId) || nameFromLabel(s.label);
    const ttc = Number.parseFloat(s.currency_amount ?? s.amount ?? "0");
    const ht = Number.parseFloat(s.currency_amount_before_tax ?? s.amount_before_tax ?? "0");
    const forced = overrideSupplier.get(supplierName.trim().toLowerCase());
    const date = SUPPLIER_DATE_OVERRIDES.get(String(s.id)) ?? s.date.slice(0, 10);
    return {
      id: s.id,
      supplierId,
      supplierName,
      date,
      month: date.slice(0, 7),
      amountTTC: ttc,
      amountHT: ht,
      remainingTTC: Math.round(Number.parseFloat(s.remaining_amount_with_tax ?? "0") * 100) / 100 || 0,
      remainingHT: Math.round(Number.parseFloat(s.remaining_amount_without_tax ?? "0") * 100) / 100 || 0,
      deadline: s.deadline ?? null,
      paid: Boolean(s.paid),
      category: forced ?? classifyCharge(supplierName, ht),
      label: s.label ?? "",
    };
  })
  .filter((r) => Number.isFinite(r.amountHT) && r.amountHT !== 0)
  .sort((a, b) => a.date.localeCompare(b.date));

// Catégories analytiques Pennylane : tag + flag « café du musée » (charges distinctes).
console.log("Récupération des catégories analytiques (tag musée)…");
let cdone = 0;
await mapPool(supplierInvoices, 3, async (r) => {
  const cats = await fetchAllPages(`/supplier_invoices/${r.id}/categories`);
  const labels = cats.map((c) => c.label).filter(Boolean);
  if (labels.length) r.pennylaneTag = labels.join(" · ");
  r.museum = labels.some((l) => /mus[ée]e/i.test(l)) || MUSEUM_SUPPLIER_RE.test(r.supplierName);
  // Priorité : override manuel > tag Pennylane > règle nom + montant (déjà appliquée).
  const forced = overrideSupplier.get(r.supplierName.trim().toLowerCase());
  const tagCat = categoryFromTag(labels.join(" "));
  if (!forced && tagCat) r.category = tagCat;
  if (++cdone % 100 === 0) console.log(`  ${cdone}/${supplierInvoices.length}`);
});
// Promotion « fournisseur musée » : si un fournisseur a au moins une facture taguée musée,
// ses AUTRES factures depuis l'ouverture du musée sont aussi du musée (rattrape les oublis
// de tag, ex. FERME DE LETOURVILLE). On borne à MUSEE_START pour ne pas happer l'historique.
const museumSupplierIds = new Set(supplierInvoices.filter((r) => r.museum).map((r) => r.supplierId));
let promoted = 0;
for (const r of supplierInvoices) {
  if (!r.museum && r.date >= MUSEE_START && museumSupplierIds.has(r.supplierId)) {
    r.museum = true;
    promoted += 1;
  }
}
console.log(`  Promotion fournisseur musée : +${promoted} facture(s) rattachée(s) au musée.`);
const museumCount = supplierInvoices.filter((r) => r.museum).length;
const museumSum = supplierInvoices.filter((r) => r.museum).reduce((a, r) => a + r.amountHT, 0);

const byCat = supplierInvoices.reduce((m, r) => ((m[r.category] = (m[r.category] ?? 0) + r.amountHT), m), {});
writeFileSync(
  join(ROOT, "src/data/suppliers.json"),
  JSON.stringify({ generatedAt, supplierInvoices }, null, 0),
);
console.log(
  `✅ ${supplierInvoices.length} factures fournisseurs → src/data/suppliers.json ` +
    `(CAPEX ${Math.round(byCat.capex ?? 0)} € · variables ${Math.round(byCat.variable ?? 0)} € · ` +
    `fixes ${Math.round(byCat.fixed ?? 0)} € · autres ${Math.round(byCat.other ?? 0)} € HT · ` +
    `dont musée ${Math.round(museumSum)} € sur ${museumCount} factures).`,
);

// --- Trésorerie : soldes des comptes + flux mensuels réels ----------------
console.log("Récupération des comptes bancaires (soldes)…");
const bankAccounts = await fetchAllPages("/bank_accounts");
const accounts = bankAccounts.map((a) => ({
  id: a.id,
  name: a.name ?? `Compte #${a.id}`,
  balance: Math.round(Number.parseFloat(a.balance ?? "0") * 100) / 100 || 0,
}));
const consolidatedBalance = Math.round(accounts.reduce((s, a) => s + a.balance, 0) * 100) / 100;
const monthly = Object.entries(cashflowByMonth)
  .map(([month, v]) => ({
    month,
    inflow: Math.round(v.inflow * 100) / 100,
    outflow: Math.round(v.outflow * 100) / 100,
    net: Math.round((v.inflow - v.outflow) * 100) / 100,
  }))
  .sort((a, b) => a.month.localeCompare(b.month));
writeFileSync(
  join(ROOT, "src/data/cashflow.json"),
  JSON.stringify(
    { generatedAt, consolidatedBalance, accounts, monthly, associateCandidates },
    null,
    0,
  ),
);
console.log(
  `✅ Trésorerie → src/data/cashflow.json (solde consolidé ${consolidatedBalance} € · ${accounts.length} comptes · ${monthly.length} mois · ${associateCandidates.length} candidats CCA).`,
);
// --- Stock (Supabase / app Lovable) : valeur d'inventaire pour le BFR ------
if (env.SUPABASE_URL && env.SUPABASE_SECRET_KEY) {
  console.log("Récupération du stock (Supabase)…");
  const sbHeaders = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` };
  const sbGet = async (path) => {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: sbHeaders });
    if (!r.ok) throw new Error(`Supabase ${r.status}`);
    return r.json();
  };
  try {
    const stock = await sbGet("stock_valuation?select=category,total_value_cents");
    const byCat = {};
    let totalCents = 0;
    for (const s of stock) {
      const c = s.total_value_cents || 0;
      totalCents += c;
      const cat = s.category || "Autre";
      byCat[cat] = (byCat[cat] || 0) + c;
    }
    const byCategory = Object.entries(byCat)
      .map(([category, cents]) => ({ category, value: Math.round(cents) / 100 }))
      .sort((a, b) => b.value - a.value);
    // Stock du popup (café du musée) : quantité × prix d'achat, produits non archivés.
    let popupCents = 0;
    try {
      const popup = await sbGet("popup_products?select=current_stock,purchase_price_cents,archived_at");
      for (const p of popup) if (!p.archived_at) popupCents += (p.current_stock || 0) * (p.purchase_price_cents || 0);
    } catch (e) {
      console.warn("  (popup_products non lu:", e.message, ")");
    }
    const stockData = {
      generatedAt,
      totalHT: Math.round(totalCents) / 100,
      count: stock.length,
      byCategory,
      museumStockHT: Math.round(popupCents) / 100,
    };
    writeFileSync(join(ROOT, "src/data/stock.json"), JSON.stringify(stockData, null, 0));
    console.log(
      `✅ Stock → src/data/stock.json (${stockData.totalHT} € · ${stock.length} produits · popup/musée ${stockData.museumStockHT} €).`,
    );
  } catch (e) {
    console.warn("⚠️ Stock Supabase non récupéré:", e.message);
  }
} else {
  console.log("(Supabase non configuré — stock ignoré)");
}

console.log("→ Committe et pousse pour mettre à jour la prod : git add -A && git commit -m 'MAJ données' && git push");

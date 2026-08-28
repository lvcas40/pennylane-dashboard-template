import "server-only";
import type { AppConfig, AssociateAccount, ClientStatus, LineCategory } from "./types";
import defaultConfig from "@/data/manual-config.json";
import clientStatusSeed from "@/data/client-status.json";

// Persistance des choix manuels de catégorie (page /classer) dans Vercel KV.
// On parle à l'API REST Upstash directement (aucune dépendance à installer).
// Selon le fournisseur, Vercel nomme les variables KV_REST_API_* (Vercel KV)
// ou UPSTASH_REDIS_REST_* (Marketplace Upstash) : on accepte les deux.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const HASH = "cena:line-overrides";

export type OverrideMap = Record<string, LineCategory>;
const VALID = new Set<LineCategory>(["location", "cafe", "oneoff"]);

export function isKvConfigured(): boolean {
  return Boolean(URL_ && TOKEN);
}

async function kv(command: (string | number)[]): Promise<unknown> {
  if (!URL_ || !TOKEN) return null;
  const res = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`KV ${res.status}`);
  const data = (await res.json()) as { result?: unknown };
  return data.result ?? null;
}

/** Lit la table des surcharges { cléLigne -> catégorie }. Ne jette jamais. */
export async function getLineOverrides(): Promise<OverrideMap> {
  try {
    const raw = await kv(["HGETALL", HASH]);
    const out: OverrideMap = {};
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const cat = String(raw[i + 1]) as LineCategory;
        if (VALID.has(cat)) out[String(raw[i])] = cat;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Enregistre le choix (y compris « café ») : la ligne est alors considérée classée. */
export async function setLineOverride(key: string, category: LineCategory): Promise<void> {
  await kv(["HSET", HASH, key, category]);
}

// --- Coûts d'achat des machines vendues comptant : page /machines ----------
const MACHINE_HASH = "cena:machine-costs";

export async function getMachineCosts(): Promise<Record<string, number>> {
  try {
    const raw = await kv(["HGETALL", MACHINE_HASH]);
    const out: Record<string, number> = {};
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const n = Number(raw[i + 1]);
        if (Number.isFinite(n)) out[String(raw[i])] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function setMachineCost(key: string, costHT: number): Promise<void> {
  if (!costHT || costHT <= 0) await kv(["HDEL", MACHINE_HASH, key]);
  else await kv(["HSET", MACHINE_HASH, key, String(Math.round(costHT * 100) / 100)]);
}

// --- Config manuelle (masse salariale, emprunts) : page /config -----------
// Valeur par défaut committée (src/data/manual-config.json) : sert de graine tant
// que rien n'a été enregistré dans KV. Dès le 1er enregistrement, KV fait foi.
const CONFIG_KEY = "cena:config";
const SEED_CONFIG: AppConfig = {
  salaries: (defaultConfig as AppConfig).salaries ?? {},
  loans: (defaultConfig as AppConfig).loans ?? [],
  provisionalMuseumSalary: (defaultConfig as AppConfig).provisionalMuseumSalary,
  associates: (defaultConfig as AppConfig).associates,
  cashFloor: (defaultConfig as AppConfig).cashFloor,
  cacTarget: (defaultConfig as AppConfig).cacTarget,
  machinesPurchased: (defaultConfig as AppConfig).machinesPurchased,
  acquisitionSpend: (defaultConfig as AppConfig).acquisitionSpend,
  salaryAidMonthly: (defaultConfig as AppConfig).salaryAidMonthly,
  salaryAidFrom: (defaultConfig as AppConfig).salaryAidFrom,
  salaryAidUntil: (defaultConfig as AppConfig).salaryAidUntil,
  loanInterestRate: (defaultConfig as AppConfig).loanInterestRate,
  isReducedRate: (defaultConfig as AppConfig).isReducedRate,
};

export async function getConfig(): Promise<AppConfig> {
  try {
    const raw = await kv(["GET", CONFIG_KEY]);
    if (!raw) return SEED_CONFIG;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const kvLoans = Array.isArray(parsed.loans) ? parsed.loans : [];
    // Associés : KV fait foi, mais on réinjecte les alias de la graine par nom
    // (les alias servent à l'auto-détection CCA et ne sont pas éditables dans l'UI,
    //  donc un enregistrement du formulaire ne doit pas les perdre).
    const seedAliases = new Map(
      (SEED_CONFIG.associates ?? []).map((a) => [a.name.trim().toLowerCase(), a.aliases]),
    );
    const kvAssoc: AssociateAccount[] =
      Array.isArray(parsed.associates) && parsed.associates.length
        ? parsed.associates
        : SEED_CONFIG.associates ?? [];
    const associates = kvAssoc.map((a) => ({
      ...a,
      aliases: a.aliases ?? seedAliases.get(String(a.name).trim().toLowerCase()),
    }));
    return {
      salaries: parsed.salaries ?? {},
      salaryPosts: Array.isArray(parsed.salaryPosts) ? parsed.salaryPosts : undefined,
      // Tant que KV ne contient aucun emprunt, on retombe sur la graine committée.
      loans: kvLoans.length ? kvLoans : SEED_CONFIG.loans,
      provisionalMuseumSalary: parsed.provisionalMuseumSalary ?? SEED_CONFIG.provisionalMuseumSalary,
      associates,
      cashFloor: parsed.cashFloor ?? SEED_CONFIG.cashFloor,
      cacTarget: parsed.cacTarget ?? SEED_CONFIG.cacTarget,
      machinesPurchased: parsed.machinesPurchased ?? SEED_CONFIG.machinesPurchased,
      acquisitionSpend:
        parsed.acquisitionSpend &&
        typeof parsed.acquisitionSpend === "object" &&
        Object.keys(parsed.acquisitionSpend).length
          ? parsed.acquisitionSpend
          : SEED_CONFIG.acquisitionSpend,
      salaryAidMonthly: parsed.salaryAidMonthly ?? SEED_CONFIG.salaryAidMonthly,
      salaryAidFrom: parsed.salaryAidFrom ?? SEED_CONFIG.salaryAidFrom,
      salaryAidUntil: parsed.salaryAidUntil ?? SEED_CONFIG.salaryAidUntil,
      loanInterestRate: parsed.loanInterestRate ?? SEED_CONFIG.loanInterestRate,
      isReducedRate: typeof parsed.isReducedRate === "boolean" ? parsed.isReducedRate : SEED_CONFIG.isReducedRate,
    };
  } catch {
    return SEED_CONFIG;
  }
}

export async function setConfig(cfg: AppConfig): Promise<void> {
  await kv(["SET", CONFIG_KEY, JSON.stringify(cfg)]);
}

// --- Rapprochement CCA : virements sortants marqués « remboursement CCA » -----
// Table { idTransaction -> nom d'associé } des candidats (cashflow.json) validés
// à la main comme remboursements de compte courant d'associé.
const CCA_HASH = "cena:cca-reconciliation";

export async function getCcaReconciliation(): Promise<Record<string, string>> {
  try {
    const raw = await kv(["HGETALL", CCA_HASH]);
    const out: Record<string, string> = {};
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const who = String(raw[i + 1]).trim();
        if (who) out[String(raw[i])] = who;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Marque (associé) ou dé-marque (null) une transaction comme remboursement CCA. */
export async function setCcaReconciliation(txnId: string, associate: string | null): Promise<void> {
  if (!associate) await kv(["HDEL", CCA_HASH, txnId]);
  else await kv(["HSET", CCA_HASH, txnId, associate]);
}

// --- Masse salariale PROJETÉE mois par mois : page /projection ---------------
const PROJ_SALARY_HASH = "cena:proj-salaries";

export async function getProjSalaries(): Promise<Record<string, number>> {
  try {
    const raw = await kv(["HGETALL", PROJ_SALARY_HASH]);
    const out: Record<string, number> = {};
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const n = Number(raw[i + 1]);
        if (/^\d{4}-\d{2}$/.test(String(raw[i])) && Number.isFinite(n)) out[String(raw[i])] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Fixe (ou efface si vide) la masse salariale projetée d'un mois. */
export async function setProjSalary(month: string, amount: number | null): Promise<void> {
  if (amount == null || amount < 0) await kv(["HDEL", PROJ_SALARY_HASH, month]);
  else await kv(["HSET", PROJ_SALARY_HASH, month, String(Math.round(amount * 100) / 100)]);
}

// --- Rémunération dirigeants (fees) PROJETÉE mois par mois : /projection -------
const PROJ_FEE_HASH = "cena:proj-fees";

export async function getProjFees(): Promise<Record<string, number>> {
  try {
    const raw = await kv(["HGETALL", PROJ_FEE_HASH]);
    const out: Record<string, number> = {};
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const n = Number(raw[i + 1]);
        if (/^\d{4}-\d{2}$/.test(String(raw[i])) && Number.isFinite(n)) out[String(raw[i])] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Fixe (ou efface si vide/négatif) la rémunération dirigeants projetée d'un mois. */
export async function setProjFee(month: string, amount: number | null): Promise<void> {
  if (amount == null || amount < 0) await kv(["HDEL", PROJ_FEE_HASH, month]);
  else await kv(["HSET", PROJ_FEE_HASH, month, String(Math.round(amount * 100) / 100)]);
}

// --- Croissances ponctuelles (machines ajoutées un mois donné) : /projection --
const PROJ_BOOST_HASH = "cena:proj-boosts";

export async function getProjBoosts(): Promise<Record<string, number>> {
  try {
    const raw = await kv(["HGETALL", PROJ_BOOST_HASH]);
    const out: Record<string, number> = {};
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const n = Number(raw[i + 1]);
        if (/^\d{4}-\d{2}$/.test(String(raw[i])) && Number.isFinite(n) && n > 0) out[String(raw[i])] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Fixe (ou efface si ≤ 0) le nombre de machines ajoutées ponctuellement un mois. */
export async function setProjBoost(month: string, machines: number | null): Promise<void> {
  if (machines == null || machines <= 0) await kv(["HDEL", PROJ_BOOST_HASH, month]);
  else await kv(["HSET", PROJ_BOOST_HASH, month, String(Math.round(machines))]);
}

// --- Statuts clients (churn / NRR / rétention) : page /config ----------------
const CLIENT_STATUS_HASH = "cena:client-status";
const CLIENT_STATUSES = new Set<ClientStatus>(["actif", "resilie", "pause", "trou", "ponctuel"]);

// Graine committée (src/data/client-status.json) : statuts connus appliqués avant toute
// saisie KV. KV surcharge la graine par client.
const STATUS_SEED = clientStatusSeed as Record<string, ClientStatus>;

export async function getClientStatuses(): Promise<Record<string, ClientStatus>> {
  try {
    const raw = await kv(["HGETALL", CLIENT_STATUS_HASH]);
    const out: Record<string, ClientStatus> = { ...STATUS_SEED };
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const st = String(raw[i + 1]) as ClientStatus;
        if (CLIENT_STATUSES.has(st)) out[String(raw[i])] = st;
      }
    }
    return out;
  } catch {
    return { ...STATUS_SEED };
  }
}

/** On écrit toujours la valeur (y compris « actif ») pour que KV surcharge la graine committée. */
export async function setClientStatus(customerId: string, status: ClientStatus | null): Promise<void> {
  if (!status) await kv(["HDEL", CLIENT_STATUS_HASH, customerId]);
  else await kv(["HSET", CLIENT_STATUS_HASH, customerId, status]);
}

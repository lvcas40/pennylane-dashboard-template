// Types partagés du dashboard.
// Montants Pennylane = TTC. On calcule le HT exact ligne par ligne (TVA variable :
// 5,5 % sur les denrées café, 20 % sur le service/matériel).

/** Nature d'une LIGNE de facture.
 *  entretien = forfait Service Cena · location = loyer de la machine · cafe = conso · oneoff = ponctuel. */
export type LineCategory = "entretien" | "location" | "cafe" | "oneoff";

/** Statut commercial d'un client (saisi à la main, alimente churn / NRR / rétention).
 *  actif = facturé normalement · resilie = churn · pause = suspendu temporairement ·
 *  trou = trou de facturation (pas un churn) · ponctuel = client one-shot (pas un churn). */
export type ClientStatus = "actif" | "resilie" | "pause" | "trou" | "ponctuel";

/** Nature d'une facture FOURNISSEUR (charges).
 *  capex = achat machine parc · variable = coût des ventes (café/lait/pièces) ·
 *  fixed = charges fixes récurrentes · fees = management fees des structures des
 *  fondateurs (isolées pour un EBITDA lisible avant/après fees) · other = ponctuelles. */
export type ChargeCategory = "capex" | "variable" | "fixed" | "fees" | "other";

/** Flux bancaires réels d'un mois (TTC) + soldes des comptes. */
export interface CashflowMonth {
  month: string;
  inflow: number; // encaissements
  outflow: number; // décaissements
  net: number;
}
export interface CashflowSnapshot {
  consolidatedBalance: number;
  accounts: { id: number; name: string; balance: number }[];
  monthly: CashflowMonth[];
  /** Virements bancaires SORTANTS candidats à un remboursement de compte courant
   *  d'associé (à rapprocher manuellement depuis /config). */
  associateCandidates?: BankTxn[];
}

/** Transaction bancaire brute (montant en € ; ici positif = sortie de trésorerie). */
export interface BankTxn {
  id: number;
  date: string; // "2026-07-15"
  amount: number; // montant décaissé (€, positif)
  label: string;
}

/** Emprunt saisi manuellement (page /config), pour le bloc crédit / DSCR. */
export interface Loan {
  name: string;
  monthly: number; // mensualité (capital + intérêts + assurance)
  remainingCapital: number; // capital restant dû
  endDate: string; // "2029-06" fin de l'emprunt
  /** Taux d'intérêt annuel de CE prêt (décimal, ex. 0.0328). Sinon taux global (config). */
  interestRate?: number;
}

/** Config manuelle éditable depuis /config (persistée dans Vercel KV).
 *  salaries : masse salariale ventilée par poste, "2026-07" -> { "Poste" -> montant }.
 *  Rétrocompat : une valeur numérique (ancien format à plat) est tolérée à la lecture. */
export interface AppConfig {
  salaries: Record<string, Record<string, number> | number>;
  salaryPosts?: string[]; // libellés des postes (colonnes de saisie)
  loans: Loan[];
  /** Salaire PROVISOIRE du café du musée (€/mois, intérim non encore facturé) : sert de repli
   *  tant qu'aucun poste « musée » n'est saisi / la facture pas reçue dans Pennylane. */
  provisionalMuseumSalary?: number;
  /** Mois de début d'application de la provision musée (ex. "2026-06") — pas avant. */
  provisionalMuseumFrom?: string;
  /** Comptes courants d'associés (saisis à la main : l'API ne donne pas les comptes 455). */
  associates?: AssociateAccount[];
  /** Plancher de trésorerie (€). Vide/0 => auto = 1,5 mois de décaissements moyens. */
  cashFloor?: number;
  /** CAC cible (€/client) pour l'alerte acquisition. Vide => 800 par défaut. */
  cacTarget?: number;
  /** Nb de machines achetées (surcharge du CAPEX moyen/machine si la détection est imprécise). */
  machinesPurchased?: number;
  /** Dépenses d'acquisition par mois (Ads, salons, commissions apporteurs) : "2026-07" -> €. */
  acquisitionSpend?: Record<string, number>;
  /** Aide à l'emploi sur le salaire de l'activité principale (€/mois) : vient EN DÉDUCTION
   *  de la masse salariale normale à partir de salaryAidFrom. */
  salaryAidMonthly?: number;
  /** Mois de début de l'aide (ex. "2026-01"). */
  salaryAidFrom?: string;
  /** Mois de FIN de l'aide (inclus, ex. "2026-07") ; sinon l'aide court indéfiniment. */
  salaryAidUntil?: string;
  /** Taux d'intérêt annuel moyen des emprunts (décimal, ex. 0.04). Défaut 4 %. */
  loanInterestRate?: number;
  /** Taux réduit d'IS 15 % applicable (SAS, capital détenu ≥75 % par personnes physiques
   *  ou holdings transparentes). Défaut true — à confirmer avec le comptable. */
  isReducedRate?: boolean;
}

/** Solde d'un compte courant d'associé à une date de mise à jour. */
export interface AssociateAccount {
  name: string; // nom de l'associé
  balance: number; // solde restant dû à la société envers l'associé, à la date asOf (€)
  asOf: string; // date de mise à jour "2026-08-01"
  /** Alias reconnus dans les libellés bancaires (holding, nom) pour auto-attribuer
   *  les virements « récupération/remboursement CCA ». Ex. ["DUPONT", "Jean Dupont"]. */
  aliases?: string[];
}

/** Masse salariale totale d'un mois (somme des postes), tolérante à l'ancien format. */
export function monthSalaryTotal(
  salaries: AppConfig["salaries"],
  ym: string,
): number {
  const v = salaries?.[ym];
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return Object.values(v).reduce((a, b) => a + (Number(b) || 0), 0);
}


/** Facture fournisseur normalisée + classée (source des charges et du CAPEX). */
export interface SupplierInvoice {
  id: number;
  supplierId: number;
  supplierName: string;
  date: string; // "2026-05-31"
  month: string; // "2026-05"
  amountTTC: number;
  amountHT: number;
  remainingTTC: number;
  remainingHT: number;
  deadline: string | null;
  paid: boolean;
  category: ChargeCategory;
  label: string;
  pennylaneTag?: string; // catégorie(s) analytique(s) Pennylane
  museum?: boolean; // charge destinée au café du musée (tag « Café du musée »)
}

/** Ligne brute renvoyée par le détail d'une facture Pennylane v2. */
export interface RawPennylaneLine {
  id: number;
  label: string | null;
  quantity?: string;
  unit?: string | null;
  unit_price?: string;
  amount: string; // TTC de la ligne
  vat_rate?: string | null; // ex. "FR_55", "FR_200"
  tax?: string; // montant de TVA de la ligne
}

/** Détail brut d'une facture (endpoint /customer_invoices/:id). */
export interface RawPennylaneInvoiceDetail {
  id: number;
  number?: string | null;
  label?: string | null;
  date: string | null;
  deadline: string | null;
  currency: string;
  amount: string; // TTC total
  amount_before_tax?: string; // HT total
  tax?: string;
  accountants_status?: string | null;
  draft?: boolean;
  customer_id?: number | null;
  customer_name?: string | null;
  lines?: RawPennylaneLine[];
}

/** Facture telle que renvoyée par la LISTE (sans les lignes). */
export interface RawPennylaneInvoiceSummary {
  id: number;
  label: string | null;
  date: string | null;
  amount: string;
  currency: string;
  status?: string | null;
  customer?: { id: number } | null;
}

/** Ligne normalisée + classée. */
export interface InvoiceLine {
  label: string;
  unit: string;
  amountTTC: number;
  amountHT: number;
  vatRate: string;
  category: LineCategory;
}

/** Montants HT d'une facture ou d'un mois, ventilés par nature.
 *  `nayax` = volet B2B2C (machines à dispo, conso payée par les utilisateurs finaux via
 *  Nayax), issu des virements bancaires — pas des factures. */
export interface CategoryTotals {
  entretien: number;
  location: number;
  cafe: number;
  oneoff: number;
  nayax: number;
  musee: number; // café du musée (encaissements CB de la caisse, comptés en brut)
  csa?: number; // activité CSA (ce que JURA nous paye) — flux de revenu distinct du MRR
  total: number;
}

/**
 * Facture normalisée : montants HT ventilés par nature (totals), SANS les lignes
 * brutes (pour rester léger et cacheable). La classification est faite en amont.
 */
export interface Invoice {
  id: number;
  customerId: number;
  customerName: string;
  date: string; // "2025-07-01"
  month: string; // "2025-07"
  day: number;
  amountTTC: number;
  amountHT: number;
  currency: string;
  label: string;
  status: string | null;
  totals: CategoryTotals;
  /** Origine : facture client, virement Nayax (B2B2C) ou caisse du café du musée. */
  channel: "invoice" | "nayax" | "musee";
  /** Paiement (factures clients uniquement). `remaining*` = reste dû (impayé). */
  paid?: boolean;
  deadline?: string | null; // date d'échéance "2026-08-31"
  remainingHT?: number; // reste dû HT (0 si payé)
  remainingTTC?: number; // reste dû TTC (montant réellement attendu en banque)
  /** Détail des lignes classées one-off (pour la page de détail). */
  oneoffLines?: { label: string; amountHT: number }[];
  /** Lignes « douteuses » (modèle de machine, montant moyen) comptées en café par
   *  défaut mais reclassables à la main depuis la page /classer. */
  ambiguousLines?: { key: string; label: string; amountHT: number }[];
}

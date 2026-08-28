import type { AppConfig, BankTxn } from "./types";

// ===========================================================================
//  Comptes courants d'associés (CCA) : dette de la société envers les fondateurs.
//  Solde saisi à la main (l'API ne donne pas les comptes 455) à une date de MAJ ;
//  les remboursements sont des virements bancaires sortants rapprochés manuellement.
//  Pur et paramétré par une date de référence => testable.
// ===========================================================================

export interface AssociateCCA {
  name: string;
  initialBalance: number; // solde saisi à la date asOf
  asOf: string; // date de mise à jour "2026-08-01"
  repaidSinceAsOf: number; // remboursements rapprochés postérieurs à asOf (réduisent le solde)
  repaidThisYear: number; // remboursements rapprochés sur l'année en cours
  remaining: number; // solde restant dû = initialBalance − repaidSinceAsOf (>= 0)
}

export interface CCAData {
  associates: AssociateCCA[];
  totalRemaining: number;
  totalRepaidThisYear: number;
  reconciledCount: number; // nombre de transactions rapprochées « remboursement CCA »
}

/**
 * @param reconciliation table { idTransaction -> nom d'associé } des virements
 *   sortants marqués « remboursement CCA » depuis l'interface.
 */
export function computeCCA(
  config: AppConfig,
  candidates: BankTxn[],
  reconciliation: Record<string, string>,
  referenceDate: Date = new Date(),
): CCAData {
  const year = String(referenceDate.getUTCFullYear());
  const byId = new Map(candidates.map((t) => [String(t.id), t]));
  const list = config.associates ?? [];

  // Attribution effective = rapprochement manuel ∪ auto-détection par libellé.
  // Auto : virement dont le libellé dit « récupération/remboursement CCA » ET contient
  // sans ambiguïté l'alias (holding) ou le nom d'un seul associé. Le manuel prime.
  const RECOV_RE = /r[eé]cup\w*\s*cca|remboursement\s*cca/i;
  const tokensOf = (a: (typeof list)[number]): string[] =>
    [a.name, ...(a.aliases ?? [])].map((x) => x.trim().toLowerCase()).filter(Boolean);
  const attributed = new Map<string, string>(); // txnId -> nom d'associé (clé minuscule)
  for (const [id, who] of Object.entries(reconciliation)) {
    if (byId.has(id)) attributed.set(id, who.trim().toLowerCase());
  }
  for (const t of candidates) {
    const id = String(t.id);
    if (attributed.has(id) || !RECOV_RE.test(t.label)) continue;
    const label = t.label.toLowerCase();
    const hits = list.filter((a) => tokensOf(a).some((tok) => label.includes(tok)));
    if (hits.length === 1) attributed.set(id, hits[0].name.trim().toLowerCase());
  }

  const associates = list.map((a) => {
    const key = a.name.trim().toLowerCase();
    let repaidSinceAsOf = 0;
    let repaidThisYear = 0;
    for (const [id, who] of attributed) {
      if (who !== key) continue;
      const t = byId.get(id);
      if (!t) continue;
      if (a.asOf && t.date >= a.asOf) repaidSinceAsOf += t.amount;
      if (t.date.slice(0, 4) === year) repaidThisYear += t.amount;
    }
    return {
      name: a.name,
      initialBalance: a.balance,
      asOf: a.asOf,
      repaidSinceAsOf,
      repaidThisYear,
      remaining: Math.max(0, a.balance - repaidSinceAsOf),
    };
  });
  return {
    associates,
    totalRemaining: associates.reduce((s, a) => s + a.remaining, 0),
    totalRepaidThisYear: associates.reduce((s, a) => s + a.repaidThisYear, 0),
    reconciledCount: attributed.size,
  };
}

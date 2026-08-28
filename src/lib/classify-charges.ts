import type { ChargeCategory } from "./types";

// ===========================================================================
//  Classement des FACTURES FOURNISSEURS en 4 natures de charge.
//  Classement au niveau de la facture (nom du fournisseur + montant HT).
//  Fonction PURE et testable.
// ===========================================================================

// Cat. 1 — CAPEX machines : achat de machine pour le parc.
//   JURA FRANCE ou EVOCA FRANCE au-dessus de 1 000 € HT ; en dessous = pièces (cat. 2).
export const MACHINE_SUPPLIER_RE = /jura|evoca/i;
export const CAPEX_THRESHOLD = 1000;

// Paiement Nayax : les factures « NAYAX » = abonnement / commissions (charge fixe) ;
// les BOÎTIERS TPE (matériel intégré aux machines, 500–2 k€) viennent du fournisseur
// GTI (Groupement Technique Industriel) => CAPEX parc.
const NAYAX_FEES_RE = /nayax/i;
const TPE_HARDWARE_RE = /groupement technique|\bg\.?t\.?i\b/i;

// Cat. 3 — Charges fixes récurrentes (abonnements, services, banque).
const FIXED_RE = /i2mp|applic\s*syst|pennylane|altair|credit\s*mutuel|cr[eé]dit\s*mutuel/i;

// Cat. 2 — Achats variables (coût des ventes) : café, lait, consommables, pièces.
const VARIABLE_RE =
  /torr[eé]f|orle\s*cash|letourville|covifruit|mag'?\s*plus|silodis|promocash|caf[eé]|\blait\b|consommable|pi[eè]ce/i;

// Fournisseurs dédiés au café du musée (à flaguer musée même sans tag Pennylane).
export const MUSEUM_SUPPLIER_RE = /silodis|promocash/i;

// Management fees des structures des fondateurs : isolées (ni EBITDA ni point mort)
// pour garder l'EBITDA lisible avant/après fees.
export const FEES_RE = /management\s*fee|honoraires?\s+de\s+gestion|fees\s+de\s+gestion|frais\s+de\s+gestion|redevance\s+de\s+gestion/i;

/**
 * Classe une facture fournisseur. Ordre : machine (CAPEX/pièces) > charges fixes >
 * achats variables > autres charges ponctuelles.
 */
export function classifyCharge(supplierName: string | null, amountHT: number): ChargeCategory {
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

// Mapping des catégories analytiques Pennylane -> nature de charge.
// Renvoie null si le tag n'indique pas une nature (nom de fournisseur, tag revenu…),
// auquel cas on retombe sur la règle nom + montant.
const TAG_FIXED_RE = /loyer|bureau|finance|\bcompta\b|comptab|banc|assurance|abonnement|logiciel|t[ée]l[ée]com|internet|honoraire/i;
const TAG_VARIABLE_RE = /caf[eé]|consommable|recyclage|accessoire|logistique|\bcsa\b|denr[ée]e|\blait\b|torr[eé]f|emballage|fourniture/i;
const TAG_CAPEX_RE = /immobilisation|mat[ée]riel de production/i;

export function categoryFromTag(tag: string | null | undefined): ChargeCategory | null {
  if (!tag) return null;
  // On ignore les tags « revenu » posés par erreur sur une charge.
  const t = tag.replace(/revenus?\s+caf[eé] du mus[ée]e/gi, "");
  if (FEES_RE.test(t) || /management/i.test(t)) return "fees";
  if (TAG_CAPEX_RE.test(t)) return "capex";
  if (TAG_FIXED_RE.test(t)) return "fixed";
  if (TAG_VARIABLE_RE.test(t)) return "variable";
  return null;
}

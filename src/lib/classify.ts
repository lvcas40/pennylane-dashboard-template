import type { CategoryTotals, InvoiceLine, LineCategory } from "./types";
import overridesData from "./overrides.json";

// ===========================================================================
//  Classement des LIGNES de facture en : location · café · one-off.
//  Une même facture mélange souvent location (forfait entretien) + café (conso),
//  d'où le classement au niveau des lignes et non du total.
// ===========================================================================

// Forfait d'entretien / service "Service Cena Café" => catégorie ENTRETIEN.
const ENTRETIEN_RE = /service cena|entretien de la machine/i;

// La ligne "Machine" (unité = Machine) = LOYER MENSUEL de la machine => catégorie LOCATION
// (récurrent, TVA 20 %). Ce n'est PAS une vente.
// Une vraie vente de machine se distingue par un montant élevé (voir SALE_THRESHOLD).
const SALE_THRESHOLD = 900;

// Modèles de machines (Jura, Evoca…). Un modèle SEUL ne suffit pas : une ligne
// "WE6" à 53 € est un loyer mensuel, pas une vente. On ne conclut à la vente que
// si le montant dépasse SALE_THRESHOLD (aucun loyer mensuel n'atteint ce niveau).
export const MACHINE_MODEL_RE =
  /\b(giga|we\d|w\d|x\d{1,2}|e\d|z\d{1,2}|d\d|j\d|s\d|f\d|c\d|g\d{3}|ena|krea|evoca|kometa)\b|dark inox|piano black|gamme professionnelle/i;

// Libellés "one-off" : vente / financement / prestation ponctuelle.
const ONEOFF_LABEL_RE =
  /\bvente\b|financement|installation|acompte|intervention|prestation|mise en service|frais de mise|d[eé]placement|reprise|\bcsa\b|formation|maintenance|r[eé]paration|\bevent\b|év[eè]nementiel/i;

/**
 * Classe une ligne. Ordre : location > loyer/vente machine > prestation one-off > café.
 * Fonction PURE et testable.
 */
export function classifyLine(
  label: string | null,
  unit: string | null,
  amountHT: number,
): LineCategory {
  const l = (label ?? "").toLowerCase();
  const u = (unit ?? "").toLowerCase();

  if (ENTRETIEN_RE.test(l)) return "entretien";
  // Ligne "Machine" = loyer mensuel récurrent (location) ; montant élevé = vente (one-off).
  // |montant| : une annulation de vente (négative) reste rangée comme la vente.
  if (/machine/.test(u)) return Math.abs(amountHT) > SALE_THRESHOLD ? "oneoff" : "location";
  // Prestations ponctuelles explicites (uniquement si la ligne a un montant).
  if (Math.abs(amountHT) > 0.01 && ONEOFF_LABEL_RE.test(l)) return "oneoff";
  // Vente d'une machine facturée "à la pièce" : modèle Jura/Evoca + montant élevé.
  if (Math.abs(amountHT) > SALE_THRESHOLD && MACHINE_MODEL_RE.test(l)) return "oneoff";
  // Tout le reste (café, denrées, gobelets, sucre, lait…) = consommation.
  return "cafe";
}

// --- Overrides manuels au niveau CLIENT (src/lib/overrides.json) ----------
// Force TOUTES les lignes d'un client dans une catégorie (ex. JURA FRANCE = oneoff).
export interface Overrides {
  byCustomerName?: Record<string, string>;
}
const VALID: ReadonlySet<LineCategory> = new Set(["entretien", "location", "cafe", "oneoff"]);

function buildOverrideMap(raw: Record<string, string>): Map<string, LineCategory> {
  const map = new Map<string, LineCategory>();
  for (const [key, value] of Object.entries(raw)) {
    if (key.startsWith("_")) continue;
    if (VALID.has(value as LineCategory)) map.set(key.trim().toLowerCase(), value as LineCategory);
  }
  return map;
}

/**
 * Ventile les lignes d'une facture en totaux HT par nature.
 * Applique l'override client (force toutes les lignes) sinon la catégorie de chaque ligne.
 */
export function computeInvoiceTotals(
  customerName: string,
  lines: InvoiceLine[],
  overrides: Overrides = overridesData as Overrides,
): CategoryTotals {
  const byName = buildOverrideMap(overrides.byCustomerName ?? {});
  const forced = byName.get(customerName.trim().toLowerCase());
  const totals: CategoryTotals = { entretien: 0, location: 0, cafe: 0, oneoff: 0, nayax: 0, musee: 0, total: 0 };
  for (const line of lines) {
    const cat = forced ?? line.category;
    totals[cat] += line.amountHT;
    totals.total += line.amountHT;
  }
  return totals;
}

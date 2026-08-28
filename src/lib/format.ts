// Helpers d'affichage. Les montants passés ici sont déjà en HT (calculé
// ligne par ligne à partir de la TVA réelle : 5,5 % café, 20 % service).

const eurFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** Formate un montant HT en euros (arrondi à l'euro). Ex. 1 234 €. */
export function eurHT(ht: number): string {
  return eurFormatter.format(ht);
}

/** Formate une variation en pourcentage signée. Ex. +12 % / -8 %. */
export function pct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${Math.round(value)} %`;
}

/** Libellé court d'un mois "2025-07" -> "juil. 25". */
export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  const label = d.toLocaleDateString("fr-FR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
  return label.replace(".", ".");
}

/** Libellé long d'un mois "2025-07" -> "juillet 2025". */
export function monthLabelLong(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

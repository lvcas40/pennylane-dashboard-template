import { pct } from "@/lib/format";

/** Carte de base : surface blanche, hairline, ombre douce navy. */
export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-surface border border-border rounded-2xl p-5 shadow-card ${className}`}
    >
      {children}
    </div>
  );
}

/** Eyebrow de section : Montserrat, capitales, discret. */
export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-muted mb-3">
      {children}
    </h2>
  );
}

/** Chip de variation : pilule douce (vert = mieux, rouge = moins bien). */
export function ChangeBadge({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null || !Number.isFinite(value)) {
    return <span className="text-xs text-muted">—</span>;
  }
  const good = invert ? value < 0 : value > 0;
  const neutral = value === 0;
  const cls = neutral
    ? "bg-surface-2 text-muted"
    : good
      ? "bg-success-soft text-success"
      : "bg-danger-soft text-danger";
  const arrow = neutral ? "" : value > 0 ? "↑" : "↓";
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tnum ${cls}`}
    >
      {arrow && <span aria-hidden>{arrow}</span>}
      {pct(value)}
    </span>
  );
}

/** Carte KPI : eyebrow, grand chiffre (Montserrat tabulaire), contexte. */
export function KpiCard({
  label,
  value,
  footer,
}: {
  label: string;
  value: string;
  footer?: React.ReactNode;
}) {
  return (
    <Card>
      <div className="text-[12px] font-medium text-muted leading-snug">{label}</div>
      <div className="font-display text-[26px] font-bold tracking-tight text-foreground mt-1.5 tnum leading-none">
        {value}
      </div>
      {footer && (
        <div className="mt-2.5 text-xs text-muted flex flex-wrap items-center gap-x-2 gap-y-1">
          {footer}
        </div>
      )}
    </Card>
  );
}

/** Flèche de tendance. */
export function TrendArrow({ trend }: { trend: "up" | "down" | "stable" }) {
  if (trend === "up") return <span className="text-success" title="En hausse">▲</span>;
  if (trend === "down") return <span className="text-danger" title="En baisse">▼</span>;
  return <span className="text-muted" title="Stable">▬</span>;
}

const CATEGORY_LABELS: Record<string, string> = {
  entretien: "Entretien",
  location: "Location",
  cafe: "Café",
  oneoff: "One-off",
};
const CATEGORY_CLASSES: Record<string, string> = {
  entretien: "bg-[var(--recurrent)]",
  location: "bg-[var(--musee)]",
  cafe: "bg-[var(--cafe)]",
  oneoff: "bg-[var(--oneoff)]",
};

/** Pastille de catégorie. */
export function CategoryBadge({ category }: { category: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={`inline-block w-2 h-2 rounded-full ${CATEGORY_CLASSES[category]}`} />
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

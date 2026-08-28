"use client";

import { useState } from "react";
import type { CostGroup, CostStructure, TagDetail } from "@/lib/charges";
import { eurHT, monthLabelLong } from "@/lib/format";
import { Card, SectionTitle } from "./ui";

const COLORS: Record<CostGroup, string> = {
  variable: "var(--cafe)",
  fixed: "var(--recurrent)",
  other: "#9a938a",
  museum: "var(--musee)",
  capex: "var(--oneoff)",
};

function ExpandableRow({
  color,
  label,
  amount,
  total,
  tags,
  bold,
}: {
  color?: string;
  label: string;
  amount: number;
  total: number;
  tags: TagDetail[];
  bold?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pct = total > 0 ? Math.round((amount / total) * 100) : 0;
  const canOpen = tags.length > 0;
  return (
    <div>
      <button
        type="button"
        onClick={() => canOpen && setOpen((o) => !o)}
        className={`flex items-center justify-between gap-3 w-full text-left text-sm py-1 ${canOpen ? "hover:text-accent cursor-pointer" : "cursor-default"}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {color && <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />}
          <span className={`truncate ${bold ? "font-medium" : ""}`}>{label}</span>
          {canOpen && <span className="text-muted text-xs">{open ? "▾" : "▸"}</span>}
        </span>
        <span className="tabular-nums whitespace-nowrap">
          {eurHT(amount)} <span className="text-muted">· {pct}%</span>
        </span>
      </button>
      {open && (
        <ul className="ml-4 border-l border-border pl-3 py-1 flex flex-col gap-1">
          {tags.map((t) => (
            <li key={t.tag} className="flex items-center justify-between gap-3 text-xs text-muted">
              <span className="truncate">{t.tag}</span>
              <span className="tabular-nums whitespace-nowrap">
                {eurHT(t.amount)} · {amount > 0 ? Math.round((t.amount / amount) * 100) : 0}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function rangeLabel(s: CostStructure): string {
  if (s.fromMonth === s.toMonth) return monthLabelLong(s.toMonth);
  return `${monthLabelLong(s.fromMonth)} → ${monthLabelLong(s.toMonth)}`;
}

export function CostStructureCard({ periods }: { periods: CostStructure[] }) {
  const [i, setI] = useState(0);
  const s = periods[i];
  const t = s.grandTotal || 1;
  const seg = (v: number) => ({ width: `${(v / t) * 100}%` });

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle>Structure des coûts (HT)</SectionTitle>
        <div className="flex gap-1 text-sm">
          {periods.map((p, k) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setI(k)}
              className={`rounded-lg px-2.5 py-1 border ${k === i ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:bg-accent-soft"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="text-xs text-muted mt-1 mb-2">
        {rangeLabel(s)} · total {eurHT(s.grandTotal)} HT · clique une ligne pour le détail
      </div>

      {/* Barre empilée */}
      <div className="flex h-4 w-full overflow-hidden rounded-full mb-4">
        <div style={{ ...seg(s.variable), background: COLORS.variable }} title="Achats variables" />
        <div style={{ ...seg(s.fixed), background: COLORS.fixed }} title="Charges fixes" />
        <div style={{ ...seg(s.other), background: COLORS.other }} title="Autres" />
        <div style={{ ...seg(s.museum), background: COLORS.museum }} title="Café du musée" />
        <div style={{ ...seg(s.capex), background: COLORS.capex }} title="Immobilisations" />
      </div>

      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {/* Charges courantes */}
        <div>
          <div className="flex items-center justify-between text-sm font-semibold border-b border-border pb-1 mb-1">
            <span>Charges courantes <span className="text-muted font-normal">(hors musée)</span></span>
            <span className="tabular-nums">{eurHT(s.courantesTotal)}</span>
          </div>
          <ExpandableRow color={COLORS.variable} label="Achats variables" amount={s.variable} total={s.courantesTotal} tags={s.details.variable} />
          <ExpandableRow color={COLORS.fixed} label="Charges fixes" amount={s.fixed} total={s.courantesTotal} tags={s.details.fixed} />
          <ExpandableRow color={COLORS.other} label="Autres" amount={s.other} total={s.courantesTotal} tags={s.details.other} />
        </div>

        {/* Musée + Immo */}
        <div>
          <div className="flex items-center justify-between text-sm font-semibold border-b border-border pb-1 mb-1">
            <span>Café du musée &amp; investissement</span>
            <span className="tabular-nums">{eurHT(s.museum + s.capex)}</span>
          </div>
          <ExpandableRow color={COLORS.museum} label="Café du musée — charges" amount={s.museum} total={s.museum + s.capex} tags={s.details.museum} bold />
          <div className="flex items-center justify-between gap-3 text-sm py-1 ml-4 text-muted">
            <span>Revenus café du musée (HT, TVA 5,5 %)</span>
            <span className="tabular-nums text-success">+ {eurHT(s.museumRevenue)}</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm py-1 ml-4 border-b border-border pb-2 mb-1">
            <span className="font-medium">= Net musée (hors salaire)</span>
            <span className={`tabular-nums font-medium ${s.museumRevenue - s.museum >= 0 ? "text-success" : "text-danger"}`}>
              {eurHT(s.museumRevenue - s.museum)}
            </span>
          </div>
          <ExpandableRow color={COLORS.capex} label="Immobilisations (CAPEX)" amount={s.capex} total={s.museum + s.capex} tags={s.details.capex} bold />
          <p className="text-xs text-muted mt-2">
            Le CAPEX est un investissement (amorti), pas une charge d’exploitation.
          </p>
        </div>
      </div>
    </Card>
  );
}

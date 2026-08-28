"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { type ComponentProps } from "react";
import type { MonthPoint, TopClient } from "@/lib/kpis";
import type { ForecastWeek } from "@/lib/cashflow";
import type { SubscriptionPoint } from "@/lib/subscriptions";
import type { ProjMonth } from "@/lib/projection";
import type { CashflowMonth } from "@/lib/types";

function monthShort(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("fr-FR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

const COLORS = {
  entretien: "#2f7d5b",
  location: "#5b8ca8",
  cafe: "#b5701f",
  nayax: "#6d4aa3",
  musee: "#0f8a8a",
  csa: "#a37b2a",
  oneoff: "#3763b4",
  bar: "#293553", // navy de marque (barres génériques : clients, fournisseurs, salaires)
  alert: "#c0392b",
};

// Grille et tooltip harmonisés au thème (greige/navy).
const GRID = "#e5e3da";
const TT_CONTENT = {
  borderRadius: 12,
  border: "1px solid #e2e0d7",
  boxShadow: "0 8px 30px -8px rgba(41,53,83,0.22)",
  fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
  fontSize: 12,
  color: "#293553",
  padding: "8px 12px",
} as const;

/** Tooltip recharts pré-stylé au thème ; accepte les mêmes props (formatter…). */
function ThemedTooltip(props: ComponentProps<typeof RechartsTooltip>) {
  return (
    <RechartsTooltip
      contentStyle={TT_CONTENT}
      labelStyle={{ fontWeight: 700, color: "#293553", marginBottom: 2 }}
      {...props}
    />
  );
}

const euro0 = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** Graphique empilé MRR + café + one-off sur 12 mois (valeurs affichées en HT). */
export function StackedRevenueChart({ data }: { data: MonthPoint[] }) {
  const rows = data.map((p) => ({
    label: p.label,
    entretien: Math.round(p.entretien),
    location: Math.round(p.location),
    cafe: Math.round(p.cafe),
    nayax: Math.round(p.nayax),
    musee: Math.round(p.musee),
    csa: Math.round(p.csa),
    oneoff: Math.round(p.oneoff),
  }));

  return (
    <div style={{ width: "100%", height: 320 }}>
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis
            tickFormatter={(v) => euro0.format(v as number)}
            tickLine={false}
            axisLine={false}
            fontSize={12}
            width={70}
          />
          <ThemedTooltip
            formatter={(value, name) => [euro0.format(Number(value)), labelFor(String(name))]}
            labelStyle={{ fontWeight: 600 }}
          />
          <Legend formatter={(v) => labelFor(v as string)} />
          <Bar dataKey="entretien" stackId="a" fill={COLORS.entretien} isAnimationActive={false} />
          <Bar dataKey="location" stackId="a" fill={COLORS.location} isAnimationActive={false} />
          <Bar dataKey="cafe" stackId="a" fill={COLORS.cafe} isAnimationActive={false} />
          <Bar dataKey="nayax" stackId="a" fill={COLORS.nayax} isAnimationActive={false} />
          <Bar dataKey="musee" stackId="a" fill={COLORS.musee} isAnimationActive={false} />
          <Bar dataKey="csa" stackId="a" fill={COLORS.csa} isAnimationActive={false} />
          <Bar
            dataKey="oneoff"
            stackId="a"
            fill={COLORS.oneoff}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Barres horizontales du top clients sur 12 mois (HT). Rouge si concentration > 15 %. */
export function TopClientsChart({ data }: { data: TopClient[] }) {
  const rows = data.map((c) => ({
    name: c.name.length > 22 ? c.name.slice(0, 21) + "…" : c.name,
    total: Math.round(c.total),
    alert: c.alert,
  }));

  return (
    <div style={{ width: "100%", height: Math.max(220, rows.length * 34) }}>
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis
            type="number"
            tickFormatter={(v) => euro0.format(v as number)}
            tickLine={false}
            axisLine={false}
            fontSize={12}
          />
          <YAxis
            type="category"
            dataKey="name"
            tickLine={false}
            axisLine={false}
            width={150}
            fontSize={12}
          />
          <ThemedTooltip formatter={(value) => [euro0.format(Number(value)), "CA 12 mois (HT)"]} />
          <Bar dataKey="total" radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {rows.map((r, i) => (
              <Cell key={i} fill={r.alert ? COLORS.alert : COLORS.bar} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Barres horizontales top fournisseurs (HT, 12 mois). */
export function TopSuppliersChart({ data }: { data: { name: string; total: number }[] }) {
  const rows = data.map((c) => ({
    name: c.name.length > 22 ? c.name.slice(0, 21) + "…" : c.name,
    total: Math.round(c.total),
  }));
  return (
    <div style={{ width: "100%", height: Math.max(220, rows.length * 34) }}>
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis
            type="number"
            tickFormatter={(v) => euro0.format(v as number)}
            tickLine={false}
            axisLine={false}
            fontSize={12}
          />
          <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={150} fontSize={12} />
          <ThemedTooltip formatter={(value) => [euro0.format(Number(value)), "Achats 12 mois (HT)"]} />
          <Bar dataKey="total" radius={[0, 4, 4, 0]} isAnimationActive={false} fill={COLORS.bar} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Encaissements vs décaissements bancaires réels par mois (TTC). */
export function CashflowChart({ data }: { data: CashflowMonth[] }) {
  const rows = data.slice(-12).map((m) => ({
    label: monthShort(m.month),
    inflow: Math.round(m.inflow),
    outflow: -Math.round(m.outflow),
  }));
  return (
    <div style={{ width: "100%", height: 280 }}>
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
          <YAxis tickFormatter={(v) => euro0.format(v as number)} tickLine={false} axisLine={false} fontSize={11} width={70} />
          <ThemedTooltip formatter={(v, n) => [euro0.format(Math.abs(Number(v))), n]} />
          <Legend />
          <Bar dataKey="inflow" name="Encaissements" fill={COLORS.entretien} isAnimationActive={false} />
          <Bar dataKey="outflow" name="Décaissements" fill={COLORS.alert} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Prévisionnel 90 jours : barres encaissements/décaissements + courbe trésorerie cumulée. */
export function ForecastChart({ data }: { data: ForecastWeek[] }) {
  const rows = data.map((w) => ({
    label: w.label,
    inflow: Math.round(w.inflow),
    outflow: -Math.round(w.outflow),
    cumulative: Math.round(w.cumulative),
  }));
  return (
    <div style={{ width: "100%", height: 300 }}>
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval={0} angle={-30} textAnchor="end" height={60} />
          <YAxis tickFormatter={(v) => euro0.format(v as number)} tickLine={false} axisLine={false} fontSize={11} width={70} />
          <ThemedTooltip formatter={(v, n) => [euro0.format(Number(v)), n]} />
          <Legend />
          <Bar dataKey="inflow" name="Encaissements" fill={COLORS.entretien} isAnimationActive={false} />
          <Bar dataKey="outflow" name="Décaissements" fill={COLORS.alert} isAnimationActive={false} />
          <Line dataKey="cumulative" name="Trésorerie cumulée" stroke={COLORS.oneoff} strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Évolution des abonnements actifs : barres = nb actifs, ligne = solde net (entrées − sorties). */
export function SubscriptionsChart({ data }: { data: SubscriptionPoint[] }) {
  const rows = data.map((p) => ({
    label: p.label,
    active: p.active,
    net: p.net,
    mrr: Math.round(p.mrr),
  }));
  return (
    <div style={{ width: "100%", height: 300 }}>
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval={0} angle={-30} textAnchor="end" height={60} />
          <YAxis yAxisId="l" tickLine={false} axisLine={false} fontSize={11} width={36} allowDecimals={false} />
          <YAxis yAxisId="r" orientation="right" tickLine={false} axisLine={false} fontSize={11} width={36} allowDecimals={false} />
          <ThemedTooltip
            formatter={(v, n) =>
              n === "MRR" ? [euro0.format(Number(v)), n] : [String(v), n]
            }
          />
          <Legend />
          <Bar yAxisId="l" dataKey="active" name="Abonnements actifs" fill={COLORS.location} isAnimationActive={false} />
          <Line yAxisId="r" dataKey="net" name="Solde net (mois)" stroke={COLORS.entretien} strokeWidth={2} dot isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Projection CA : barres empilées récurrent/Nayax/musée + ligne EBITDA (24 mois). */
export function ProjectionRevenueChart({ data }: { data: ProjMonth[] }) {
  const rows = data.map((p) => ({
    label: p.label,
    recurring: Math.round(p.recurring),
    nayax: Math.round(p.nayax),
    museum: Math.round(p.museum),
    ebitda: Math.round(p.ebitda),
  }));
  return (
    <div style={{ width: "100%", height: 320 }}>
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval={1} angle={-30} textAnchor="end" height={50} />
          <YAxis tickFormatter={(v) => euro0.format(v as number)} tickLine={false} axisLine={false} fontSize={11} width={64} />
          <ThemedTooltip formatter={(v, n) => [euro0.format(Number(v)), labelFor(String(n))]} />
          <Legend formatter={(v) => labelFor(v as string)} />
          <Bar dataKey="recurring" name="entretien" stackId="a" fill={COLORS.entretien} isAnimationActive={false} />
          <Bar dataKey="nayax" stackId="a" fill={COLORS.nayax} isAnimationActive={false} />
          <Bar dataKey="museum" name="musee" stackId="a" fill={COLORS.musee} isAnimationActive={false} />
          <Line dataKey="ebitda" name="EBITDA" stroke={COLORS.oneoff} strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Projection masse salariale : barres par mois + ligne EBITDA (impact de l'embauche). */
export function ProjectionSalaryChart({ data }: { data: ProjMonth[] }) {
  const rows = data.map((p) => ({ label: p.label, salary: Math.round(p.salary), ebitda: Math.round(p.ebitda) }));
  return (
    <div style={{ width: "100%", height: 300 }}>
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval={1} angle={-30} textAnchor="end" height={50} />
          <YAxis tickFormatter={(v) => euro0.format(v as number)} tickLine={false} axisLine={false} fontSize={11} width={64} />
          <ThemedTooltip formatter={(v, n) => [euro0.format(Number(v)), n === "salary" ? "Masse salariale" : "EBITDA"]} />
          <Legend formatter={(v) => (v === "salary" ? "Masse salariale" : "EBITDA")} />
          <Bar dataKey="salary" fill={COLORS.bar} isAnimationActive={false} />
          <Line dataKey="ebitda" stroke={COLORS.entretien} strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Projection trésorerie : ligne solde projeté + plancher (24 mois). */
export function ProjectionCashChart({ data, floor }: { data: ProjMonth[]; floor: number }) {
  const rows = data.map((p) => ({ label: p.label, cash: Math.round(p.cash) }));
  const breach = data.some((p) => p.cash < floor);
  return (
    <div style={{ width: "100%", height: 300 }}>
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval={1} angle={-30} textAnchor="end" height={50} />
          <YAxis tickFormatter={(v) => euro0.format(v as number)} tickLine={false} axisLine={false} fontSize={11} width={64} />
          <ThemedTooltip formatter={(v, n) => [euro0.format(Number(v)), n]} />
          <ReferenceLine y={floor} stroke={COLORS.alert} strokeDasharray="4 3" label={{ value: "plancher", fontSize: 10, fill: COLORS.alert, position: "insideTopRight" }} />
          <Line dataKey="cash" name="Trésorerie projetée" stroke={breach ? COLORS.alert : COLORS.entretien} strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function labelFor(key: string): string {
  return key === "entretien"
    ? "Entretien (service)"
    : key === "location"
      ? "Location (loyer machine)"
      : key === "cafe"
        ? "Café / conso"
      : key === "nayax"
        ? "Nayax (B2B2C)"
        : key === "musee"
          ? "Café du musée"
          : key === "csa"
            ? "CSA (JURA)"
            : key === "oneoff"
              ? "One-off"
              : key;
}

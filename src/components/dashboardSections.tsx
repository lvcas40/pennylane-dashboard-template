import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, ChangeBadge, KpiCard, SectionTitle } from "@/components/ui";
import {
  CashflowChart,
  ForecastChart,
  StackedRevenueChart,
  SubscriptionsChart,
  TopClientsChart,
  TopSuppliersChart,
} from "@/components/charts";
import { StarGauge } from "@/components/StarGauge";
import { CostStructureCard } from "@/components/CostStructure";
import type { DashboardBundle } from "@/lib/dashboard";
import { eurHT, monthLabelLong } from "@/lib/format";

// Sections du dashboard extraites telles quelles de l'ancienne page longue, pour
// être redistribuées dans les pages thématiques. Aucun calcul, aucun rendu modifié.

const DSCR_COLOR = { green: "text-success", orange: "text-[var(--cafe)]", red: "text-danger" } as const;
type B = { b: DashboardBundle };

// --- Indicateur star (couverture du point mort) ----------------------------
function HeroStat({
  label,
  value,
  tone = "neutral",
  extra,
}: {
  label: string;
  value: string;
  tone?: "neutral" | "pos" | "neg";
  extra?: ReactNode;
}) {
  const valueColor =
    tone === "pos" ? "text-success" : tone === "neg" ? "text-danger" : "text-foreground";
  return (
    <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
      <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted leading-tight">
        {label}
      </div>
      <div className={`font-display text-lg font-bold tnum leading-none mt-1.5 ${valueColor}`}>
        {value}
      </div>
      {extra && <div className="mt-1.5">{extra}</div>}
    </div>
  );
}

export function StarSection({ b }: B) {
  const { p, d } = b;
  const multiple =
    p.coveragePct != null
      ? `${(p.coveragePct / 100).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×`
      : "—";
  const margin = p.recurringAvg3m - p.breakEven;
  return (
    <Card className="border-accent/15">
      <div className="grid gap-6 lg:grid-cols-[240px_1fr] items-center">
        <div className="flex justify-center">
          <StarGauge pct={p.coveragePct} />
        </div>
        <div className="flex flex-col gap-4 min-w-0">
          <div>
            <SectionTitle>Santé — couverture du point mort</SectionTitle>
            <p className="text-[15px] text-foreground leading-snug">
              Le récurrent (entretien + location + café) couvre{" "}
              <strong className="font-display font-extrabold">{multiple}</strong> le point mort.
              Au-delà de 100 %, tout le reste du chiffre d’affaires est du profit.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <HeroStat
              label="Récurrent moyen 3 mois"
              value={eurHT(p.recurringAvg3m)}
              extra={
                <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                  vs M-1 <ChangeBadge value={d.contract.changeVsPrev} />
                </span>
              }
            />
            <HeroStat label="Point mort mensuel" value={eurHT(p.breakEven)} />
            <HeroStat
              label="Marge de sécurité"
              value={eurHT(margin)}
              tone={margin >= 0 ? "pos" : "neg"}
            />
          </div>
          {!p.salaryKnown && (
            <p className="text-xs text-danger">
              ⚠️ Masse salariale de {monthLabelLong(p.referenceMonth)} non saisie — renseigne-la dans{" "}
              <a href="/config" className="underline">Config</a> pour un point mort exact.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

// --- Revenus : KPI du mois -------------------------------------------------
export function RevenueTopKpis({ b }: B) {
  const { d } = b;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="MRR — contrat récurrent (entretien + location + café)"
          value={eurHT(d.contract.current)}
          footer={
            <>
              <span>vs M-1</span> <ChangeBadge value={d.contract.changeVsPrev} />
              <span className="ml-2">
                entretien {eurHT(d.entretien.current)} · location {eurHT(d.location.current)} · café{" "}
                {eurHT(d.cafe.current)}
              </span>
            </>
          }
        />
        <KpiCard
          label="Nayax (B2B2C, machines à dispo)"
          value={eurHT(d.nayax.current)}
          footer={
            <>
              <span>vs M-1</span> <ChangeBadge value={d.nayax.changeVsPrev} />
            </>
          }
        />
        <KpiCard
          label="Café du musée (encaissements HT)"
          value={eurHT(d.musee.current)}
          footer={
            <>
              <span>vs M-1</span> <ChangeBadge value={d.musee.changeVsPrev} />
            </>
          }
        />
        <KpiCard
          label="CA one-off (ventes / prestations)"
          value={eurHT(d.oneoff.current)}
          footer={<span>Cumul année : {eurHT(d.oneoff.cumulYtd)}</span>}
        />
      </div>
      {(d.csa.current > 0 || d.csa.cumulYtd > 0) && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="CSA (activité JURA)"
            value={eurHT(d.csa.current)}
            footer={
              <span>
                Cumul année : {eurHT(d.csa.cumulYtd)} · flux distinct du MRR (ni abonnement ni churn)
              </span>
            }
          />
        </div>
      )}
    </>
  );
}

export function CaTotalKpis({ b }: B) {
  const { d } = b;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        label="CA total facturé (mois)"
        value={eurHT(d.caTotal.current)}
        footer={
          d.caTotal.sameMonthLastYear !== null ? (
            <>
              <span>vs N-1</span>{" "}
              <ChangeBadge
                value={((d.caTotal.current - d.caTotal.sameMonthLastYear) / d.caTotal.sameMonthLastYear) * 100}
              />
            </>
          ) : (
            <span>tous canaux inclus</span>
          )
        }
      />
      <KpiCard
        label="CA cumulé (année en cours)"
        value={eurHT(d.caTotal.cumulYtd)}
        footer={
          d.caTotal.cumulYtdLastYear !== null && d.caTotal.cumulYtdLastYear > 0 ? (
            <>
              <span>vs même période N-1</span>{" "}
              <ChangeBadge
                value={((d.caTotal.cumulYtd - d.caTotal.cumulYtdLastYear) / d.caTotal.cumulYtdLastYear) * 100}
              />
            </>
          ) : (
            <span>N-1 : {eurHT(d.caTotal.cumulYtdLastYear ?? 0)}</span>
          )
        }
      />
      <KpiCard
        label="Clients facturés (mois)"
        value={String(d.clientsThisMonth)}
        footer={<span>{d.newClients.length} nouveau(x) ce mois</span>}
      />
      <KpiCard label="Panier moyen / client (mois)" value={eurHT(d.averageBasket)} />
    </div>
  );
}

// --- Impayés (résumé) ------------------------------------------------------
export function ReceivablesSummary({ b }: B) {
  const { d } = b;
  return (
    <Card>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="text-sm text-muted">Impayés — créances clientes 2026 (TTC)</div>
        <Link
          href="/impayes"
          className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-accent-soft whitespace-nowrap"
        >
          Voir le détail →
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 mt-3">
        <div className="rounded-xl border border-danger/40 px-4 py-3">
          <div className="text-xs text-muted">En retard (échéance dépassée)</div>
          <div className="text-2xl font-semibold mt-1 tabular-nums text-danger">
            {eurHT(d.receivables.overdueTTC)}
          </div>
          <div className="text-xs text-muted mt-1">{d.receivables.overdueCount} facture(s)</div>
        </div>
        <div className="rounded-xl border border-border px-4 py-3">
          <div className="text-xs text-muted">À venir (pas encore dû)</div>
          <div className="text-2xl font-semibold mt-1 tabular-nums">{eurHT(d.receivables.upcomingTTC)}</div>
          <div className="text-xs text-muted mt-1">{d.receivables.upcomingCount} facture(s)</div>
        </div>
      </div>
    </Card>
  );
}

// --- Évolution du CA (12 mois empilé) --------------------------------------
export function StackedRevenueSection({ b }: B) {
  return (
    <Card>
      <SectionTitle>
        Évolution du CA sur 12 mois (entretien · location · café · Nayax · café musée · CSA · one-off)
      </SectionTitle>
      <StackedRevenueChart data={b.d.monthlySeries} />
    </Card>
  );
}

// --- Top clients + alertes contraction + nouveaux clients ------------------
export function TopClientsSection({ b }: B) {
  const { d } = b;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <SectionTitle>Top clients — 12 mois glissants</SectionTitle>
        <TopClientsChart data={d.topClients} />
        {d.topClients.some((c) => c.alert) && (
          <p className="text-xs text-danger mt-2">
            ⚠️ En rouge : client représentant plus de 15 % du CA (risque de concentration).
          </p>
        )}
      </Card>
      <div className="flex flex-col gap-6">
        <Card>
          <SectionTitle>Alertes contraction (&gt; 20 % sur 2 mois)</SectionTitle>
          {d.contractionAlerts.length === 0 ? (
            <p className="text-sm text-muted">Aucune alerte. 👍</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {d.contractionAlerts.map((a) => (
                <li key={a.customerId} className="py-2 flex items-center justify-between gap-3">
                  <span className="text-sm font-medium truncate">{a.name}</span>
                  <span className="text-sm text-muted tabular-nums">
                    {eurHT(a.from)} → {eurHT(a.to)}{" "}
                    <span className="text-danger font-medium">({Math.round(a.dropPct)} %)</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <SectionTitle>Nouveaux clients du mois</SectionTitle>
          {d.newClients.length === 0 ? (
            <p className="text-sm text-muted">Aucun nouveau client ce mois.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {d.newClients.map((c) => (
                <li key={c.customerId} className="py-2 flex items-center justify-between gap-3">
                  <span className="text-sm font-medium truncate">{c.name}</span>
                  <span className="text-sm text-muted tabular-nums">{eurHT(c.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

// --- Récurrence & rétention (churn, NRR, LTV) ------------------------------
export function RetentionSection({ b }: B) {
  const { ret } = b;
  return (
    <>
      <SectionTitle>Récurrence &amp; rétention</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-sm text-muted">NRR 12 mois</div>
          <div
            className={`text-2xl font-semibold mt-1 tabular-nums ${
              ret.nrr12mPct == null
                ? ""
                : ret.nrr12mPct >= 100
                  ? "text-success"
                  : ret.nrr12mPct >= 90
                    ? "text-[var(--cafe)]"
                    : "text-danger"
            }`}
          >
            {ret.nrr12mPct == null ? "—" : `${Math.round(ret.nrr12mPct)} %`}
          </div>
          <div className="text-xs text-muted mt-1">
            MRR actuel de la cohorte d’il y a 12 mois / son MRR d’alors ({eurHT(ret.cohortMrrNow)} /{" "}
            {eurHT(ret.cohortMrrThen)}). &gt; 100 % = l’expansion compense les pertes.
          </div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Churn mensuel (moy. 6 mois)</div>
          <div
            className={`text-2xl font-semibold mt-1 tabular-nums ${
              ret.churnAvg6mPct == null
                ? ""
                : ret.churnAvg6mPct < 2
                  ? "text-success"
                  : ret.churnAvg6mPct < 5
                    ? "text-[var(--cafe)]"
                    : "text-danger"
            }`}
          >
            {ret.churnAvg6mPct == null ? "—" : `${ret.churnAvg6mPct.toFixed(1)} %`}
          </div>
          <div className="text-xs text-muted mt-1">
            MRR résilié / MRR du mois précédent · <strong>{ret.churnedCountYtd} résilié(s) en{" "}
            {ret.referenceMonth.slice(0, 4)}</strong>
            {ret.churnedMrrYtd > 0 && <> ({eurHT(ret.churnedMrrYtd)} de MRR)</>} · {ret.churnedCount6m} sur 6 mois.
          </div>
        </Card>
        <KpiCard
          label="Panier moyen (MRR / client)"
          value={eurHT(ret.avgMrrPerClient)}
          footer={<span>{ret.activeClients} clients récurrents actifs</span>}
        />
        <Card>
          <div
            className="text-sm text-muted"
            title={`LTV = panier moyen (${eurHT(ret.avgMrrPerClient)}) × marge brute (${Math.round(
              ret.grossMarginPct * 100,
            )} %) / churn mensuel moyen (${ret.churnAvg6mPct == null ? "—" : ret.churnAvg6mPct.toFixed(1) + " %"})`}
          >
            LTV (valeur vie client) <span className="cursor-help">ⓘ</span>
          </div>
          <div className="text-2xl font-semibold mt-1 tabular-nums">
            {ret.ltv == null ? "—" : eurHT(ret.ltv)}
          </div>
          <div className="text-xs text-muted mt-1">
            {ret.ltvMonths == null
              ? "churn nul ou insuffisant"
              : `durée de vie ${ret.ltvCapped ? "plafonnée à" : "~"} ${Math.round(ret.ltvMonths)} mois · marge brute ${Math.round(ret.grossMarginPct * 100)} %`}
            {ret.ltvCapped && (
              <span className="block text-[var(--warn)]">
                ⚠️ churn très faible sur peu d’historique → durée de vie plafonnée à 5 ans (LTV prudente).
              </span>
            )}
          </div>
        </Card>
      </div>
      {ret.unqualifiedDrops > 0 && (
        <p className="text-xs text-[var(--cafe)] -mt-2">
          ⚠️ {ret.unqualifiedDrops} client(s) tombé(s) à zéro ce mois encore « actif » — qualifie-les dans{" "}
          <a href="/config" className="underline">Config</a> (résilié / trou / ponctuel) pour un churn exact.
        </p>
      )}
    </>
  );
}

// --- Acquisition (CAC) -----------------------------------------------------
export function CacSection({ b }: B) {
  const { cac, ret } = b;
  return (
    <>
      <SectionTitle>Acquisition (CAC)</SectionTitle>
      {!cac.hasSpend ? (
        <Card>
          <p className="text-sm text-muted">
            En attente des premières dépenses d’acquisition. Saisis-les dans{" "}
            <a href="/config" className="underline">Config</a> (Ads, salons, commissions apporteurs) pour
            activer le CAC et le ratio LTV/CAC.
          </p>
        </Card>
      ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="CAC (mois)"
            value={cac.cacMonth == null ? "—" : eurHT(cac.cacMonth)}
            footer={<span>{eurHT(cac.spendMonth)} / {cac.newClientsMonth} nouveau(x) client(s)</span>}
          />
          <Card>
            <div className="text-[12px] font-medium text-muted leading-snug">CAC (moy. 3 mois)</div>
            <div
              className={`font-display text-[26px] font-bold tracking-tight mt-1.5 tnum leading-none ${
                cac.cacAvg3m == null ? "text-foreground" : cac.cacAboveTarget ? "text-danger" : "text-success"
              }`}
            >
              {cac.cacAvg3m == null ? "—" : eurHT(cac.cacAvg3m)}
            </div>
            <div className="mt-2.5 text-xs text-muted">
              cible {eurHT(cac.cacTarget)} · {eurHT(cac.spend3m)} / {cac.newClients3m} client(s)
            </div>
          </Card>
          <KpiCard
            label="Nouveaux clients (mois)"
            value={String(cac.newClientsMonth)}
            footer={<span>dépense d’acquisition {eurHT(cac.spendMonth)}</span>}
          />
          <Card>
            <div className="text-sm text-muted">Ratio LTV / CAC</div>
            <div className={`text-2xl font-semibold mt-1 tabular-nums ${cac.ltvCacLevel ? DSCR_COLOR[cac.ltvCacLevel] : ""}`}>
              {cac.ltvCacRatio == null ? "—" : `${cac.ltvCacRatio.toFixed(1)}×`}
            </div>
            <div className="text-xs text-muted mt-1">
              LTV {ret.ltv == null ? "—" : eurHT(ret.ltv)} / CAC · seuils : vert &gt; 3 · orange 1,5–3 · rouge &lt; 1,5
            </div>
          </Card>
        </div>
        {cac.cacAvg3m != null && (
          <p className={`text-sm ${cac.cacAboveTarget ? "text-danger" : "text-success"}`}>
            {cac.cacAboveTarget
              ? `⚠️ CAC (${eurHT(cac.cacAvg3m)}) au-dessus de la cible de ${eurHT(cac.cacTarget)}/client — payback long, ralentis ou optimise les canaux.`
              : `✓ CAC (${eurHT(cac.cacAvg3m)}) sous la cible de ${eurHT(cac.cacTarget)}/client — acquisition rentable.`}{" "}
            Cible modifiable dans <a href="/config" className="underline">Config</a>.
          </p>
        )}
        </>
      )}
    </>
  );
}

// --- Abonnements actifs ----------------------------------------------------
export function SubscriptionsSection({ b }: B) {
  const { subs } = b;
  return (
    <>
      <SectionTitle>Abonnements actifs (contrats récurrents)</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Abonnements actifs"
          value={String(subs.activeNow)}
          footer={
            <span>
              solde net dernier mois{" "}
              <span className={subs.netLastMonth >= 0 ? "text-success" : "text-danger"}>
                {subs.netLastMonth >= 0 ? "+" : ""}
                {subs.netLastMonth}
              </span>{" "}
              ({subs.addedLastMonth} entré(s) · {subs.lostLastMonth} sorti(s))
            </span>
          }
        />
        <KpiCard
          label="MRR récurrent (abonnements)"
          value={eurHT(subs.mrrNow)}
          footer={<span>panier moyen {eurHT(subs.activeNow > 0 ? subs.mrrNow / subs.activeNow : 0)}/abonnement</span>}
        />
        <div className="lg:col-span-2">
          <Card className="h-full">
            <SectionTitle>Évolution des abonnements — 12 mois</SectionTitle>
            <SubscriptionsChart data={subs.series} />
          </Card>
        </div>
      </div>
      <Card>
        <SectionTitle>Liste des abonnements actifs ({subs.list.length})</SectionTitle>
        <div className="overflow-x-auto max-h-[26rem] overflow-y-auto">
          <table className="text-sm w-full data-table data-table--compact">
            <thead className="sticky top-0 bg-surface">
              <tr className="text-muted text-left">
                <th className="font-medium px-2 py-1">Client</th>
                <th className="font-medium px-2 py-1 text-right">MRR</th>
                <th className="font-medium px-2 py-1 text-right">Entretien</th>
                <th className="font-medium px-2 py-1 text-right">Location</th>
                <th className="font-medium px-2 py-1 text-right">Café</th>
                <th className="font-medium px-2 py-1">Depuis</th>
              </tr>
            </thead>
            <tbody>
              {subs.list.map((s) => (
                <tr key={s.customerId} className="border-t border-border">
                  <td className="px-2 py-1.5">{s.name}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-medium whitespace-nowrap">{eurHT(s.mrr)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-muted whitespace-nowrap">{eurHT(s.entretien)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-muted whitespace-nowrap">{eurHT(s.location)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-muted whitespace-nowrap">{eurHT(s.cafe)}</td>
                  <td className="px-2 py-1.5 text-muted whitespace-nowrap">{monthLabelLong(s.since)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

// --- Charges : structure des coûts (composant existant) --------------------
export function CostStructureSection({ b }: B) {
  return <CostStructureCard periods={b.costStructures} />;
}

// --- Charges : KPI du mois -------------------------------------------------
export function ChargesKpis({ b }: B) {
  const { ch } = b;
  return (
    <>
      <SectionTitle>
        Charges &amp; investissement parc — {monthLabelLong(ch.referenceMonth)} (activité normale, hors café du musée)
      </SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Charges fixes — run rate (moy. 3 mois)"
          value={eurHT(ch.fixedRunRate)}
          footer={<span>ce mois : {eurHT(ch.fixedCurrent)}</span>}
        />
        <KpiCard
          label="Achats variables (coût des ventes)"
          value={eurHT(ch.variableCurrent)}
          footer={
            <span>
              CA récurrent {eurHT(ch.recurringPerMachine)}/machine · coût {eurHT(ch.consumableCostPerMachine)}/machine
            </span>
          }
        />
        <KpiCard
          label="Marge brute café (12 mois)"
          value={ch.cafeCostRatioPct12m != null ? `${Math.round(100 - ch.cafeCostRatioPct12m)} %` : "—"}
          footer={<span>coût café {eurHT(ch.cafeCost12m)} / revenu {eurHT(ch.cafeRevenue12m)}</span>}
        />
        <KpiCard
          label="Dotation aux amortissements (mois)"
          value={eurHT(ch.amortizationCurrent)}
          footer={<span>parc actif : {ch.activeMachines} machines</span>}
        />
      </div>
    </>
  );
}

// --- Charges : CAPEX + top fournisseurs ------------------------------------
export function CapexTopSuppliers({ b }: B) {
  const { ch } = b;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="border-[var(--oneoff)]/30">
        <SectionTitle>Investissement parc (CAPEX machines) — hors exploitation</SectionTitle>
        <div className="flex items-baseline gap-6 mt-1">
          <div>
            <div className="text-2xl font-semibold tabular-nums">{eurHT(ch.capexCurrent)}</div>
            <div className="text-xs text-muted">CAPEX du mois</div>
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums">{eurHT(ch.capexCumulYtd)}</div>
            <div className="text-xs text-muted">cumul {ch.referenceMonth.slice(0, 4)}</div>
          </div>
        </div>
        <p className="text-xs text-muted mt-3">
          Amorti en linéaire sur 5 ans. Le CAPEX n’entre ni dans l’EBITDA ni dans le cashflow d’exploitation.
        </p>
      </Card>
      <Card>
        <SectionTitle>Top 10 fournisseurs — 12 mois glissants</SectionTitle>
        <TopSuppliersChart data={ch.topSuppliers.map((s) => ({ name: s.name, total: s.total12m }))} />
      </Card>
    </div>
  );
}

// --- Charges : ventilation café par fournisseur ----------------------------
export function CafeVentilation({ b }: B) {
  const { ch } = b;
  return (
    <Card>
      <SectionTitle>
        Ventilation des achats café / conso par fournisseur — 12 mois ({eurHT(ch.variableTotal12m)})
      </SectionTitle>
      <div className="overflow-x-auto max-h-[26rem] overflow-y-auto mt-1">
        <table className="text-sm w-full data-table data-table--compact">
          <thead className="sticky top-0 bg-surface">
            <tr className="text-muted text-left">
              <th className="font-medium px-2 py-1">Fournisseur</th>
              <th className="font-medium px-2 py-1 text-right">HT 12 mois</th>
              <th className="font-medium px-2 py-1 text-right">Factures</th>
              <th className="font-medium px-2 py-1 text-right">Part</th>
            </tr>
          </thead>
          <tbody>
            {ch.variableBySupplier.map((s) => (
              <tr key={s.name} className="border-t border-border">
                <td className="px-2 py-1.5">{s.name}</td>
                <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(s.amount)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-muted">{s.count}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-muted">
                  {ch.variableTotal12m > 0 ? Math.round((s.amount / ch.variableTotal12m) * 100) : 0} %
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted mt-2">
        Achats variables (café, lait, denrées, consommables, pièces) hors café du musée. Détail produit
        indisponible (factures fournisseurs mono-ligne).
      </p>
    </Card>
  );
}

// --- Café du musée : compte de résultat ------------------------------------
export function MuseumSection({ b }: B) {
  const { museum } = b;
  return (
    <Card className="border-[var(--musee)]/40">
      <SectionTitle>Café du musée — compte de résultat ({monthLabelLong(museum.referenceMonth)})</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-4 mt-1">
        <div>
          <div className="text-xl font-semibold tabular-nums">{eurHT(museum.revenue)}</div>
          <div className="text-xs text-muted">encaissements (HT, TVA 5,5 %)</div>
        </div>
        <div>
          <div className="text-xl font-semibold tabular-nums">− {eurHT(museum.charges)}</div>
          <div className="text-xs text-muted">charges musée ({museum.chargesCount})</div>
        </div>
        <div>
          <div className="text-xl font-semibold tabular-nums">− {eurHT(museum.salary)}</div>
          <div className="text-xs text-muted">
            masse salariale musée{museum.salaryProvisional && <span className="text-[var(--cafe)]"> · provisoire</span>}
          </div>
        </div>
        <div>
          <div className={`text-xl font-semibold tabular-nums ${museum.result >= 0 ? "text-success" : "text-danger"}`}>
            {eurHT(museum.result)}
          </div>
          <div className="text-xs text-muted">résultat musée</div>
        </div>
      </div>
      <div className="mt-4 border-t border-border pt-3">
        <div className="text-sm font-medium mb-2">
          Ventilation des charges par fournisseur — depuis l’ouverture ({eurHT(museum.chargesCumul)})
        </div>
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-sm">
          {museum.chargesBySupplier.map((s) => (
            <li key={s.name} className="flex justify-between gap-2">
              <span className="truncate text-muted">
                {s.name} <span className="text-xs">({s.count})</span>
              </span>
              <span className="tabular-nums whitespace-nowrap">{eurHT(s.amount)}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted mt-2">
          Un fournisseur = un volet (fournil Becques, boissons, gobelets Dan Cup, verres Duralex, produits
          frais Ferme de Letourville…). Le détail produit (canettes vs kombucha) n’est pas disponible : les
          factures Pennylane sont mono-ligne, sans lignes produits.
        </p>
      </div>
      <p className="text-xs text-muted mt-3">
        Revenus en HT (TVA 5,5 % retirée). Charges taguées « Café du musée » + factures des fournisseurs
        100 % musée non tagués (ex. Ferme de Letourville). Le CA et ces charges/salaire sont aussi intégrés à
        l’EBITDA global ; ce bloc en donne la vue isolée.
      </p>
    </Card>
  );
}

// --- Rentabilité : KPI du mois ---------------------------------------------
export function RentabiliteKpis({ b }: B) {
  const { p, museum } = b;
  return (
    <>
      <SectionTitle>
        Rentabilité — {monthLabelLong(p.referenceMonth)} (HT, hors CAPEX · activité normale, hors café du musée)
      </SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="EBITDA (mois)"
          value={eurHT(p.ebitda)}
          footer={
            <span>
              CA {eurHT(p.caHT)} − variables − fixes − salaire
              {p.machineCogsMonth > 0 && <> − machines {eurHT(p.machineCogsMonth)}</>}
            </span>
          }
        />
        <KpiCard
          label="Résultat d’exploitation"
          value={eurHT(p.operatingResult)}
          footer={<span>EBITDA − amortissements {eurHT(p.amortization)}</span>}
        />
        <KpiCard
          label="Point mort (mois)"
          value={eurHT(p.breakEven)}
          footer={<span>fixes {eurHT(p.fixedHT)} + salaire {eurHT(p.salary)} + emprunts {eurHT(p.loanMonthly)}</span>}
        />
        <KpiCard
          label="Masse salariale (mois, nette)"
          value={p.salaryKnown ? eurHT(p.salary) : "à saisir"}
          footer={
            <span>
              {p.salaryAid > 0 ? (
                <>brut {eurHT(p.salaryGross)} − aide emploi {eurHT(p.salaryAid)}</>
              ) : (
                "hors café du musée · éditable dans Config"
              )}
            </span>
          }
        />
      </div>
      <p className="text-xs text-muted -mt-2">
        EBITDA de l’activité normale (parc machines), café du musée exclu et isolé dans son P&amp;L.
        Résultat musée {eurHT(museum.result)} → <strong>EBITDA consolidé {eurHT(p.ebitda + museum.result)}</strong>.
      </p>
    </>
  );
}

// --- Rentabilité : payback machine -----------------------------------------
export function PaybackKpis({ b }: B) {
  const { ch, inv, machineCount, capexPerMachineHT, marginPerMachine, paybackMonths } = b;
  return (
    <Card className="border-accent/40 bg-accent-soft/30">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,240px)_1fr] items-center">
        <div className="text-center lg:text-left">
          <div className="text-xs uppercase tracking-wide text-muted">Payback machine — parc</div>
          <div className="text-5xl font-bold tabular-nums mt-1">
            {paybackMonths == null ? "—" : Math.round(paybackMonths)}
            <span className="text-2xl font-semibold text-muted"> mois</span>
          </div>
          <div className="text-sm text-muted mt-1">
            ≈ {paybackMonths == null ? "—" : (paybackMonths / 12).toFixed(1)} ans pour rembourser une
            machine
          </div>
        </div>
        <div>
          <SectionTitle>Combien de temps une machine met à se rembourser</SectionTitle>
          <p className="text-sm text-muted mt-1">
            <strong>Métrique structurelle du parc</strong>, pas un chiffre du mois : elle ne varie pas
            d’un mois à l’autre. CAPEX parc <strong>{eurHT(ch.parkCapexHT)}</strong> ÷ marge cash{" "}
            <strong>{eurHT(ch.parkCashMarginMonthly)}/mois</strong> (récurrent + Nayax − consommables,
            hors amortissement, lissée 12 mois). Inclut les machines mises à dispo (EVOCA/Nayax).
          </p>
          <div className="grid gap-3 sm:grid-cols-2 mt-3">
            <div className="rounded-xl border border-border bg-surface px-3 py-2">
              <div className="text-xs text-muted">Marge cash / machine</div>
              <div className="text-lg font-semibold tabular-nums">{eurHT(marginPerMachine)}/mois</div>
            </div>
            <div className="rounded-xl border border-border bg-surface px-3 py-2">
              <div className="text-xs text-muted">CAPEX moyen / machine (HT)</div>
              <div className="text-lg font-semibold tabular-nums">{eurHT(capexPerMachineHT)}</div>
              <div className="text-[11px] text-muted">
                {machineCount} machines {inv.machinesOverride ? "(saisi)" : "(parc actif, réglable en Config)"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

// --- Rentabilité : marge ventes machines -----------------------------------
export function MachineMarginSection({ b }: B) {
  const { machineSalesTotal, comptantTotal } = b;
  return (
    <Card>
      <SectionTitle>Marge sur ventes machines (comptant) — cumul (toutes périodes)</SectionTitle>
      <div className="flex items-baseline gap-6 mt-1 flex-wrap">
        <div>
          <div className="text-2xl font-semibold tabular-nums">{eurHT(machineSalesTotal)}</div>
          <div className="text-xs text-muted">ventes machines</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums">{eurHT(comptantTotal)}</div>
          <div className="text-xs text-muted">coûts d’achat saisis</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-success">{eurHT(machineSalesTotal - comptantTotal)}</div>
          <div className="text-xs text-muted">marge</div>
        </div>
        <a href="/machines" className="ml-auto rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-accent-soft self-center">
          Saisir les coûts →
        </a>
      </div>
    </Card>
  );
}

// --- Trésorerie : comptes courants d'associés ------------------------------
export function CcaSection({ b }: B) {
  const { cca, p } = b;
  if (cca.associates.length === 0) return null;
  const year = p.referenceMonth.slice(0, 4);
  const anyBalance = cca.associates.some((a) => a.initialBalance > 0);
  return (
    <>
      <SectionTitle>Comptes courants d’associés — suivi</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Solde total restant dû"
          value={anyBalance ? eurHT(cca.totalRemaining) : "à renseigner"}
          footer={<span>dette de la société envers les associés</span>}
        />
        <KpiCard
          label={`Récupéré en ${year}`}
          value={eurHT(cca.totalRepaidThisYear)}
          footer={<span>{cca.reconciledCount} virement(s) « récupération CCA »</span>}
        />
        <Card>
          <div className="text-sm text-muted mb-2">Par associé</div>
          <ul className="flex flex-col gap-2">
            {cca.associates.map((a) => (
              <li key={a.name} className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium truncate">{a.name}</span>
                <span className="flex items-baseline gap-2 text-xs">
                  <span className="text-success tabular-nums">récupéré {eurHT(a.repaidThisYear)}</span>
                  <span className="tabular-nums font-semibold text-foreground">
                    {a.initialBalance > 0 ? `reste ${eurHT(a.remaining)}` : "reste : à saisir"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="text-xs text-muted -mt-2">
        Récupérations <strong>auto-détectées</strong> depuis les libellés bancaires (holding/associé + « récupération CCA »).
        Saisis le <strong>solde initial</strong> de chaque CCA dans{" "}
        <a href="/config" className="underline">Config</a> (avec la date) pour obtenir le « reste dû ».
      </p>
    </>
  );
}

// --- Trésorerie : crédit (DSCR) --------------------------------------------
export function CreditSection({ b }: B) {
  const { credit } = b;
  return (
    <>
      <SectionTitle>Crédit</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Échéances mensuelles (emprunts)"
          value={eurHT(credit.totalMonthly)}
          footer={<span>{credit.loans.length} emprunt(s)</span>}
        />
        <KpiCard
          label="Capital restant dû (total)"
          value={eurHT(credit.totalRemaining)}
          footer={<span>saisi dans Config</span>}
        />
        <Card>
          <div className="text-sm text-muted">DSCR (couverture de la dette)</div>
          <div className={`text-2xl font-semibold mt-1 tabular-nums ${credit.dscrLevel ? DSCR_COLOR[credit.dscrLevel] : ""}`}>
            {credit.dscr == null ? "—" : credit.dscr.toFixed(2)}
          </div>
          <div className="text-xs text-muted mt-1">
            EBITDA moy. 3 mois / échéances · seuils : vert &gt; 1,5 · orange 1–1,5 · rouge &lt; 1
          </div>
        </Card>
      </div>
      {credit.loans.length > 0 && (
        <Card>
          <SectionTitle>Emprunts en cours</SectionTitle>
          <ul className="flex flex-col divide-y divide-border text-sm">
            {credit.loans.map((l, i) => (
              <li key={i} className="py-2 flex items-center justify-between gap-3">
                <span className="font-medium truncate">{l.name}</span>
                <span className="text-muted tabular-nums">
                  {eurHT(l.monthly)}/mois · reste {eurHT(l.remainingCapital)} · fin {l.endDate || "—"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

// --- Trésorerie : cockpit de pilotage (position, BFR, leviers, pistes) -------
export function TresoPilotageSection({ b }: B) {
  const { cash, inv, bfr, d } = b;
  const solde = cash.consolidatedBalance;
  const floor = inv.cashFloor;
  const headroom = inv.headroom;
  const below = headroom < 0;
  const day = bfr.caTTC12m / 365;
  const dso = day > 0 ? Math.round(bfr.encoursClients / day) : null;
  const stockDays = day > 0 ? Math.round(bfr.stockHT / day) : null;
  const runway = inv.avgMonthlyOutflow > 0 ? solde / inv.avgMonthlyOutflow : null;
  const impayes = d.receivables.overdueTTC;
  const box = "rounded-xl bg-surface-2 border border-border px-3.5 py-3";
  const boxLabel = "text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted leading-tight";
  const boxValue = "font-display text-lg font-bold tnum leading-none mt-1.5";
  return (
    <>
      <SectionTitle>Pilotage de la trésorerie</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Solde consolidé"
          value={eurHT(solde)}
          footer={<span>{runway != null ? `≈ ${runway.toFixed(1)} mois de décaissements` : "—"}</span>}
        />
        <KpiCard
          label="Plancher de sécurité"
          value={eurHT(floor)}
          footer={<span>1,5 × décaissements médians</span>}
        />
        <Card>
          <div className="text-[12px] font-medium text-muted leading-snug">Écart au plancher</div>
          <div className={`font-display text-[26px] font-bold tracking-tight mt-1.5 tnum leading-none ${below ? "text-danger" : "text-success"}`}>
            {eurHT(headroom)}
          </div>
          <div className="mt-2.5 text-xs text-muted">{below ? "⚠️ sous le coussin de sécurité" : "✓ au-dessus du coussin"}</div>
        </Card>
        <KpiCard
          label="Projection 90 j (point bas)"
          value={eurHT(inv.projectedMinBalance)}
          footer={
            <span className={inv.belowFloor ? "text-danger" : "text-success"}>
              {inv.belowFloor ? "passe sous le plancher" : "reste au-dessus"}
            </span>
          }
        />
      </div>

      <Card>
        <SectionTitle>Où ton cash est immobilisé — BFR {eurHT(bfr.bfr)}</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={box}>
            <div className={boxLabel}>Créances clients</div>
            <div className={boxValue}>{eurHT(bfr.encoursClients)}</div>
            <div className="text-xs text-muted mt-1.5">
              {dso != null ? `≈ ${dso} j de délai de paiement` : ""} · dont <span className="text-danger">{eurHT(impayes)} en retard</span>
            </div>
          </div>
          <div className={box}>
            <div className={boxLabel}>Stock (Cena)</div>
            <div className={boxValue}>{eurHT(bfr.stockHT)}</div>
            <div className="text-xs text-muted mt-1.5">{stockDays != null ? `≈ ${stockDays} j de CA immobilisés` : ""}</div>
          </div>
          <div className={box}>
            <div className={boxLabel}>Dettes fournisseurs</div>
            <div className={boxValue}>{eurHT(bfr.encoursFournisseurs)}</div>
            <div className="text-xs text-muted mt-1.5">tu paies vite — peu de délai obtenu</div>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Leviers pour libérer du cash</SectionTitle>
        <ul className="flex flex-col divide-y divide-border text-sm">
          {impayes > 0 && (
            <li className="py-2 flex items-center justify-between gap-3">
              <span>🔴 <strong>Encaisser les impayés en retard</strong> — relance les {d.receivables.overdueCount} facture(s).</span>
              <span className="text-success font-semibold whitespace-nowrap">+{eurHT(impayes)}</span>
            </li>
          )}
          <li className="py-2 flex items-center justify-between gap-3">
            <span>📦 <strong>Dégonfler le stock</strong>{stockDays != null ? ` (${stockDays} j de CA)` : ""} — chaque € en moins = 1 € de tréso.</span>
            <span className="text-muted whitespace-nowrap">jusqu’à {eurHT(bfr.stockHT)}</span>
          </li>
          <li className="py-2 flex items-center justify-between gap-3">
            <span>🤝 <strong>Négocier des délais fournisseurs</strong> (30–45 j) — tu paies trop vite, ça libère du cash sans coût.</span>
            <span className="text-muted whitespace-nowrap">récurrent</span>
          </li>
          <li className="py-2 flex items-center justify-between gap-3">
            <span>🐢 <strong>Doser le rythme de pose</strong> — moins de CAPEX / leasing d’un coup (voir Projection).</span>
            <span className="text-muted whitespace-nowrap">cash</span>
          </li>
        </ul>
      </Card>

      <Card className="border-accent/20">
        <SectionTitle>Pistes pour progresser</SectionTitle>
        <ul className="text-sm text-muted-strong list-disc pl-5 flex flex-col gap-1.5">
          <li><strong>Regarde le solde chaque semaine</strong> + la projection 90 j : anticipe les creux avant qu’ils arrivent.</li>
          <li><strong>Relance les impayés dès J+7</strong> après échéance — un process simple = du cash récupéré vite.</li>
          <li><strong>Facture tôt / mensualise</strong> les contrats pour lisser les encaissements.</li>
          <li><strong>Négocie le délai fournisseurs</strong> : passer de « payé vite » à 30–45 j est le levier BFR le plus indolore.</li>
          <li><strong>Garde le coussin</strong> = 1,5 mois de décaissements ({eurHT(floor)}). Tant que tu es en dessous, priorité au cash avant toute distribution (fees compris).</li>
          <li><strong>Finance plutôt qu’achète</strong> le matériel (déjà en place) : la sortie de cash est étalée.</li>
        </ul>
      </Card>
    </>
  );
}

// --- Trésorerie : soldes + flux réels --------------------------------------
export function CashflowSection({ b }: B) {
  const { cash, lastCashMonth } = b;
  return (
    <>
      <SectionTitle>Trésorerie (TTC)</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Solde consolidé (tous comptes)"
          value={eurHT(cash.consolidatedBalance)}
          footer={<span>{cash.accounts.length} comptes</span>}
        />
        <KpiCard
          label="Flux net du dernier mois"
          value={lastCashMonth ? eurHT(lastCashMonth.net) : "—"}
          footer={
            lastCashMonth ? (
              <span>encaissé {eurHT(lastCashMonth.inflow)} · décaissé {eurHT(lastCashMonth.outflow)}</span>
            ) : undefined
          }
        />
        <Card>
          <div className="text-sm text-muted mb-1">Soldes par compte</div>
          <ul className="text-xs text-muted flex flex-col gap-0.5">
            {cash.accounts.map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span className="truncate">{a.name}</span>
                <span className="tabular-nums">{eurHT(a.balance)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card>
        <SectionTitle>Encaissements vs décaissements — 12 mois (TTC)</SectionTitle>
        <CashflowChart data={cash.monthly} />
      </Card>
    </>
  );
}

// --- Trésorerie : FCF, plancher, capacité de pose --------------------------
export function FcfSection({ b }: B) {
  const { inv } = b;
  return (
    <>
      <SectionTitle>Free cash flow &amp; capacité d’investissement</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Free cash flow (mois)"
          value={eurHT(inv.fcfMonth)}
          footer={
            <span>
              flux net {eurHT(inv.netMonth)} − CAPEX {eurHT(inv.capexMonthTTC)} · moy. 3 mois {eurHT(inv.fcfAvg3m)}
            </span>
          }
        />
        <KpiCard
          label="Plancher de trésorerie"
          value={eurHT(inv.cashFloor)}
          footer={
            <span>
              {inv.cashFloorAuto ? "auto : 1,5 × décaissements médians" : "saisi dans Config"} · médiane{" "}
              {eurHT(inv.avgMonthlyOutflow)}
            </span>
          }
        />
        <KpiCard
          label="CAPEX moyen / machine (TTC)"
          value={eurHT(inv.capexPerMachine)}
          footer={<span>{inv.machinesPurchased} machine(s) {inv.machinesOverride ? "(surchargé)" : "détectée(s)"}</span>}
        />
        <KpiCard
          label="Capacité de pose autofinancée"
          value={`${inv.machinesPerMonth.toFixed(1)}/mois`}
          footer={
            <span>
              soit {Math.floor(inv.machinesFromHeadroom)} machine(s) tout de suite (marge {eurHT(inv.headroom)} au-dessus du plancher)
            </span>
          }
        />
      </div>
    </>
  );
}

// --- Trésorerie : BFR (besoin en fonds de roulement) -----------------------
export function BfrSection({ b }: B) {
  const { bfr, stock } = b;
  return (
    <>
      <SectionTitle>Besoin en fonds de roulement (BFR)</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-sm text-muted">BFR</div>
          <div className={`text-2xl font-semibold mt-1 tabular-nums ${bfr.bfr <= 0 ? "text-success" : ""}`}>
            {eurHT(bfr.bfr)}
          </div>
          <div className="text-xs text-muted mt-1">
            {bfr.bfrDays == null ? "—" : `${Math.round(bfr.bfrDays)} jours de CA`} ·{" "}
            {bfr.bfr <= 0 ? "le cycle finance la croissance" : "trésorerie immobilisée"}
          </div>
        </Card>
        <KpiCard
          label="Encours clients (créances)"
          value={eurHT(bfr.encoursClients)}
          footer={<span>factures émises non encaissées (TTC)</span>}
        />
        <KpiCard
          label="Stock (Cena)"
          value={eurHT(bfr.stockHT)}
          footer={<span>{stock.count} produits · musée exclu ({eurHT(stock.museumStockHT)} à part)</span>}
        />
        <KpiCard
          label="Encours fournisseurs (dettes)"
          value={eurHT(bfr.encoursFournisseurs)}
          footer={<span>factures reçues non payées (TTC)</span>}
        />
      </div>
      <p className="text-xs text-muted -mt-2">
        BFR = encours clients + stock Cena − encours fournisseurs = {eurHT(bfr.encoursClients)} +{" "}
        {eurHT(bfr.stockHT)} − {eurHT(bfr.encoursFournisseurs)}. Négatif = les clients paient avant les
        fournisseurs (croissance autofinancée). Stock lu depuis Lovable (Supabase).
        {stock.byCategory.length > 0 && (
          <> Stock : {stock.byCategory.map((c) => `${c.category} ${Math.round(c.value)} €`).join(" · ")}.</>
        )}
      </p>
    </>
  );
}

// --- Trésorerie : prévisionnel 90 jours ------------------------------------
export function ForecastSection({ b }: B) {
  const { inv, forecast, cash } = b;
  return (
    <Card className={inv.belowFloor ? "border-danger/50" : undefined}>
      <SectionTitle>Prévisionnel de trésorerie — 90 jours (TTC)</SectionTitle>
      {inv.belowFloor && (
        <p className="text-sm text-danger font-medium -mt-1 mb-2">
          ⚠️ La projection 90 j descend à {eurHT(inv.projectedMinBalance)}, sous le plancher de {eurHT(inv.cashFloor)}.
        </p>
      )}
      <ForecastChart data={forecast} />
      <p className="text-xs text-muted mt-2">
        Factures déjà émises (clients à échoir − fournisseurs à payer − échéances d’emprunt) +{" "}
        <strong>encaissements récurrents attendus</strong> (MRR pas encore facturé, ajouté dès la 5ᵉ semaine
        pour ne pas double-compter). Variation de trésorerie, hors solde de départ. Solde projeté le plus
        bas : {eurHT(inv.projectedMinBalance)} (départ {eurHT(cash.consolidatedBalance)}).
      </p>
    </Card>
  );
}

// --- Vue d'ensemble : 6 cartes résumé (avec lien vers le détail) -----------
function SummaryCard({ label, value, sub, href }: { label: string; value: string; sub?: ReactNode; href: string }) {
  return (
    <Link
      href={href}
      className="group bg-surface border border-border rounded-2xl p-5 shadow-card transition-colors hover:border-border-strong hover:bg-surface-2/40"
    >
      <div className="text-[12px] font-medium text-muted leading-snug">{label}</div>
      <div className="font-display text-[26px] font-bold tracking-tight text-foreground mt-1.5 tnum leading-none">
        {value}
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="text-xs text-muted">{sub}</div>
        <span className="inline-flex items-center gap-0.5 text-xs font-medium text-accent whitespace-nowrap opacity-70 group-hover:opacity-100 transition-opacity">
          détail
          <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

export function OverviewCards({ b }: B) {
  const { d, p, cash, lastCashMonth } = b;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <SummaryCard
        label="MRR — contrat récurrent"
        value={eurHT(d.contract.current)}
        sub={<>vs M-1 <ChangeBadge value={d.contract.changeVsPrev} /></>}
        href="/revenus"
      />
      <SummaryCard
        label="CA total facturé (mois)"
        value={eurHT(d.caTotal.current)}
        sub={<>cumul année {eurHT(d.caTotal.cumulYtd)}</>}
        href="/revenus"
      />
      <SummaryCard
        label="EBITDA (mois)"
        value={eurHT(p.ebitda)}
        sub={<>point mort {eurHT(p.breakEven)}</>}
        href="/rentabilite"
      />
      <SummaryCard
        label="Trésorerie consolidée"
        value={eurHT(cash.consolidatedBalance)}
        sub={<>{cash.accounts.length} comptes</>}
        href="/tresorerie"
      />
      <SummaryCard
        label="Impayés en retard"
        value={eurHT(d.receivables.overdueTTC)}
        sub={<>{d.receivables.overdueCount} facture(s)</>}
        href="/impayes"
      />
      <SummaryCard
        label="Flux net du dernier mois"
        value={lastCashMonth ? eurHT(lastCashMonth.net) : "—"}
        sub={lastCashMonth ? <>encaissé {eurHT(lastCashMonth.inflow)}</> : undefined}
        href="/tresorerie"
      />
    </div>
  );
}

// --- Vue d'ensemble : alertes actionnables uniquement ----------------------
export function OverviewAlerts({ b }: B) {
  const { d, inv } = b;
  const hasContraction = d.contractionAlerts.length > 0;
  const hasOverdue = d.receivables.overdueCount > 0;
  const belowFloor = inv.belowFloor;
  const none = !hasContraction && !hasOverdue && !belowFloor;
  return (
    <Card>
      <SectionTitle>Alertes — à traiter</SectionTitle>
      {none ? (
        <p className="text-sm text-muted">Aucune alerte. 👍</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {belowFloor && (
            <li className="py-2 flex items-center justify-between gap-3">
              <span className="text-sm">
                ⚠️ Projection de trésorerie 90 j <strong>{eurHT(inv.projectedMinBalance)}</strong>, sous le
                plancher de {eurHT(inv.cashFloor)}
              </span>
              <Link href="/tresorerie" className="text-xs text-accent hover:underline whitespace-nowrap">
                Trésorerie →
              </Link>
            </li>
          )}
          {hasOverdue && (
            <li className="py-2 flex items-center justify-between gap-3">
              <span className="text-sm">
                💸 Impayés en retard : <strong>{eurHT(d.receivables.overdueTTC)}</strong> sur{" "}
                {d.receivables.overdueCount} facture(s)
              </span>
              <Link href="/impayes" className="text-xs text-accent hover:underline whitespace-nowrap">
                Impayés →
              </Link>
            </li>
          )}
          {hasContraction && (
            <li className="py-2 flex items-center justify-between gap-3">
              <span className="text-sm">
                📉 {d.contractionAlerts.length} client(s) en contraction (&gt; 20 % sur 2 mois) :{" "}
                {d.contractionAlerts.slice(0, 3).map((a) => a.name).join(", ")}
                {d.contractionAlerts.length > 3 && "…"}
              </span>
              <Link href="/revenus" className="text-xs text-accent hover:underline whitespace-nowrap">
                Revenus →
              </Link>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}

// --- Bilan annuel : agrégation mois par mois (CA -> EBITDA -> IS -> net) ----
export function BilanSection({ b }: B) {
  const { bilan, bfr, cash, stock, p } = b;
  const t = bilan.totals;
  const cell = "px-2 py-1.5 text-right tabular-nums whitespace-nowrap";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard label={`CA cumulé ${bilan.year}`} value={eurHT(t.ca)} footer={<span>tous canaux</span>} />
        <KpiCard label={`EBITDA cumulé ${bilan.year}`} value={eurHT(t.ebitda)} footer={<span>consolidé (musée inclus)</span>} />
        <KpiCard
          label="Point mort mensuel"
          value={eurHT(p.breakEven)}
          footer={
            <span>
              {p.coveragePct == null
                ? "charges fixes + salaire + échéances"
                : `couvert à ${Math.round(p.coveragePct)} % par le récurrent`}
            </span>
          }
        />
        <KpiCard
          label="Point mort annuel"
          value={eurHT(p.breakEven * 12)}
          footer={
            <span>
              {p.recurringAvg3m > 0
                ? `≈ ${Math.round((p.breakEven / p.recurringAvg3m) * 365)} j de récurrent · run-rate 12 × ${eurHT(p.breakEven)}`
                : `run-rate : 12 × ${eurHT(p.breakEven)}/mois`}
            </span>
          }
        />
        <KpiCard
          label={`Résultat net estimé ${bilan.year}`}
          value={eurHT(t.resultNet)}
          footer={<span>après IS {eurHT(t.isTax)} (barème 15 % / 25 %)</span>}
        />
        <KpiCard
          label="BFR"
          value={eurHT(bfr.bfr)}
          footer={<span>{bfr.bfrDays == null ? "—" : `${Math.round(bfr.bfrDays)} j de CA`} · stock {eurHT(stock.totalHT)}</span>}
        />
        <KpiCard
          label="Résultat courant avant impôt"
          value={eurHT(t.resultBeforeTax)}
          footer={<span>rés. expl. {eurHT(t.operatingResult)} − intérêts {eurHT(t.interest)}</span>}
        />
        <KpiCard label="Trésorerie consolidée" value={eurHT(cash.consolidatedBalance)} footer={<span>{cash.accounts.length} comptes</span>} />
      </div>

      <Card>
        <SectionTitle>Compte de résultat {bilan.year} — mois par mois (cumul en bas)</SectionTitle>
        <div className="overflow-x-auto">
          <table className="text-sm w-full data-table data-table--compact">
            <thead>
              <tr className="text-muted text-left">
                <th className="px-2 py-1 font-medium">Mois</th>
                <th className="px-2 py-1 font-medium text-right">CA</th>
                <th className="px-2 py-1 font-medium text-right">EBITDA</th>
                <th className="px-2 py-1 font-medium text-right">Amort.</th>
                <th className="px-2 py-1 font-medium text-right">Rés. expl.</th>
                <th className="px-2 py-1 font-medium text-right">Intérêts</th>
                <th className="px-2 py-1 font-medium text-right">Avant impôt</th>
                <th className="px-2 py-1 font-medium text-right">IS</th>
                <th className="px-2 py-1 font-medium text-right">Rés. net</th>
              </tr>
            </thead>
            <tbody>
              {bilan.months.map((m) => (
                <tr key={m.month} className="border-t border-border">
                  <td className="px-2 py-1.5 capitalize">{m.label}</td>
                  <td className={cell}>{eurHT(m.ca)}</td>
                  <td className={cell}>{eurHT(m.ebitda)}</td>
                  <td className={`${cell} text-muted`}>−{eurHT(m.amortization)}</td>
                  <td className={cell}>{eurHT(m.operatingResult)}</td>
                  <td className={`${cell} text-muted`}>−{eurHT(m.interest)}</td>
                  <td className={cell}>{eurHT(m.resultBeforeTax)}</td>
                  <td className={`${cell} text-muted`}>−{eurHT(m.isTax)}</td>
                  <td className={`${cell} font-medium ${m.resultNet >= 0 ? "text-success" : "text-danger"}`}>
                    {eurHT(m.resultNet)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border font-semibold">
                <td className="px-2 py-1.5">Cumul {bilan.year}</td>
                <td className={cell}>{eurHT(t.ca)}</td>
                <td className={cell}>{eurHT(t.ebitda)}</td>
                <td className={cell}>−{eurHT(t.amortization)}</td>
                <td className={cell}>{eurHT(t.operatingResult)}</td>
                <td className={cell}>−{eurHT(t.interest)}</td>
                <td className={cell}>{eurHT(t.resultBeforeTax)}</td>
                <td className={cell}>−{eurHT(t.isTax)}</td>
                <td className={`${cell} ${t.resultNet >= 0 ? "text-success" : "text-danger"}`}>{eurHT(t.resultNet)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="text-xs text-muted mt-2">
          EBITDA consolidé (activité normale + résultat musée). Intérêts d’emprunt aux taux réels par
          prêt. IS estimé au barème SAS (15 % jusqu’à 42 500 € de bénéfice, 25 % au-delà), appliqué au
          bénéfice cumulé. BFR = encours clients + stock Cena − encours fournisseurs.
        </p>
      </Card>
    </>
  );
}

// --- Pied de page : source des données -------------------------------------
export function DataFootnote({ b }: B) {
  const { generatedAt } = b;
  return (
    <p className="text-xs text-muted text-center pt-2">
      Montants HT (calculés ligne par ligne selon la TVA réelle). Devise : EUR. Source : Pennylane.
      {generatedAt && (
        <> Données au {new Date(generatedAt).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}.</>
      )}
    </p>
  );
}

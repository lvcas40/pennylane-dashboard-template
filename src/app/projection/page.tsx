import { AppHeader } from "@/components/AppHeader";
import { Card, KpiCard, SectionTitle, ChangeBadge } from "@/components/ui";
import { ProjectionRevenueChart, ProjectionCashChart, ProjectionSalaryChart } from "@/components/charts";
import { resolvePeriod } from "@/lib/period";
import { loadDashboard } from "@/lib/dashboard";
import { computeProjection, type ProjPlan } from "@/lib/projection";
import { getProjSalaries, getProjBoosts, getProjFees, isKvConfigured } from "@/lib/kv";
import { ProjSalaryGrid } from "@/components/ProjSalaryGrid";
import { ProjBoostGrid } from "@/components/ProjBoostGrid";
import { ProjFeeGrid } from "@/components/ProjFeeGrid";
import { eurHT, monthLabelLong } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PLANS: { key: ProjPlan; label: string }[] = [
  { key: "prudent", label: "Prudent" },
  { key: "tendance", label: "Tendance" },
  { key: "ambitieux", label: "Ambitieux" },
];

export default async function ProjectionPage({
  searchParams,
}: {
  searchParams: Promise<{ mois?: string; plan?: string; salaire?: string; embauche_mois?: string; embauche_cout?: string; fees?: string; fees_pct?: string; fin_taux?: string; fin_mois?: string }>;
}) {
  const { mois, plan: planRaw, salaire, embauche_mois, embauche_cout, fees, fees_pct, fin_taux, fin_mois } = await searchParams;
  const period = resolvePeriod(mois);
  const periodProps = {
    selectedMonth: period.selectedMonth,
    months: period.months,
    isPartial: period.isPartial,
    lastComplete: period.lastComplete,
  };
  const b = await loadDashboard(period.referenceDate);
  if (b.status === "error") {
    return (
      <>
        <AppHeader subtitle="Projection" period={periodProps} />
        <main className="mx-auto max-w-6xl px-4 py-10">
          <Card className="border-danger/40">
            <p className="text-sm text-muted">{b.message}</p>
          </Card>
        </main>
      </>
    );
  }

  const plan: ProjPlan = planRaw === "prudent" || planRaw === "ambitieux" ? planRaw : "tendance";
  // Base par défaut = 0 (pas de salaire tant que rien n'est saisi) ; réglable via le
  // champ « base » ou mois par mois dans la grille.
  const salaryMonthly = salaire != null && salaire !== "" ? Math.max(0, Number(salaire) || 0) : 0;
  const hireCost = Number(embauche_cout) > 0 ? Number(embauche_cout) : 0;
  const hireMonth: string = /^\d{4}-\d{2}$/.test(embauche_mois ?? "") ? (embauche_mois as string) : "2026-11";
  const feesMonthly = Number(fees) > 0 ? Number(fees) : 0;
  const feesPayoutPct = fees_pct != null && fees_pct !== "" ? Math.max(0, Math.min(100, Number(fees_pct) || 0)) / 100 : 0.4;
  // Financement machines : taux saisi en %/an, durée en mois (modifiable selon le contrat).
  const financeRate = fin_taux != null && fin_taux !== "" ? Math.max(0, Math.min(99, Number(fin_taux) || 0)) / 100 : 0.04;
  const financeMonths = Number(fin_mois) > 0 ? Math.round(Number(fin_mois)) : 60;
  const [projSalaries, projBoosts, projFees] = await Promise.all([
    getProjSalaries(),
    getProjBoosts(),
    getProjFees(),
  ]);
  const proj = computeProjection(
    b,
    {
      plan,
      salaryMonthly,
      hireMonth: hireCost > 0 ? hireMonth : undefined,
      hireCost,
      projSalaries,
      feesMonthly,
      feesPayoutPct,
      projFees,
      financeRate,
      financeMonths,
      punctualCA: projBoosts,
    },
    period.referenceDate,
  );
  const salaryRows = proj.months.map((m) => ({
    month: m.month,
    label: monthLabelLong(m.month),
    fallback: salaryMonthly + (hireCost > 0 && m.month >= hireMonth ? hireCost : 0),
    saved: projSalaries[m.month] ?? null,
  }));
  const boostRows = proj.months.map((m) => ({
    month: m.month,
    label: monthLabelLong(m.month),
    saved: projBoosts[m.month] ?? null,
  }));
  const feeRows = proj.months.map((m) => ({
    month: m.month,
    label: monthLabelLong(m.month),
    fallback: Math.round(m.feesEstimate), // placeholder = estimation (% EBITDA plafonnée)
    saved: projFees[m.month] ?? null,
  }));
  const totalFees = proj.months.reduce((a, m) => a + m.fees, 0);
  const totalBoost = Object.values(projBoosts).reduce((a, n) => a + n, 0);

  // CA annuel : réel (facturé, b.d.monthlySeries.total) + projeté (proj.months.caTotal), par année.
  const yearAgg = new Map<string, { ca: number; months: number; hasProj: boolean }>();
  const addYear = (month: string, amount: number, isProj: boolean) => {
    const y = month.slice(0, 4);
    const e = yearAgg.get(y) ?? { ca: 0, months: 0, hasProj: false };
    e.ca += amount;
    e.months += 1;
    e.hasProj = e.hasProj || isProj;
    yearAgg.set(y, e);
  };
  for (const mp of b.d.monthlySeries) addYear(mp.month, mp.total, false);
  for (const mo of proj.months) addYear(mo.month, mo.caTotal, true);
  const caYears = [...yearAgg.entries()]
    .sort(([a], [z]) => a.localeCompare(z))
    .map(([year, e], i, arr) => {
      const prev = i > 0 ? arr[i - 1][1] : null;
      const full = e.months >= 12;
      const yoy = prev && prev.months >= 12 && full && prev.ca > 0 ? (e.ca / prev.ca - 1) * 100 : null;
      return { year, ca: e.ca, months: e.months, full, hasProj: e.hasProj, yoy };
    });
  // MRR mensuel (récurrent café) : dernier mois réel -> projeté fin de période.
  const lastActual = b.d.monthlySeries[b.d.monthlySeries.length - 1];
  const mrrActual = lastActual ? lastActual.entretien + lastActual.location + lastActual.cafe : 0;
  const mrrEnd = proj.months[proj.months.length - 1]?.recurring ?? 0;
  const projEndYear = proj.months[proj.months.length - 1]?.month.slice(0, 4) ?? "";
  // Parc réel (MAD/comptant/TPE inclus, surchargé en Config) plutôt que les seules
  // machines facturées en récurrent : on le fait grandir des poses projetées.
  const fleetToday = b.inv.machinesPurchased;
  const fleetEnd = fleetToday + (proj.milestones.machinesEnd - b.ch.activeMachines);

  const qs = (o: Record<string, string>) => {
    const p = new URLSearchParams();
    if (mois) p.set("mois", mois);
    if (plan !== "tendance") p.set("plan", plan);
    if (salaire != null && salaire !== "") p.set("salaire", String(Math.max(0, Number(salaire) || 0)));
    if (hireCost > 0) p.set("embauche_cout", String(hireCost));
    if (hireCost > 0 && hireMonth) p.set("embauche_mois", hireMonth);
    if (feesMonthly > 0) p.set("fees", String(feesMonthly));
    if (fin_taux != null && fin_taux !== "") p.set("fin_taux", fin_taux);
    if (fin_mois != null && fin_mois !== "") p.set("fin_mois", fin_mois);
    if (fees_pct != null && fees_pct !== "") p.set("fees_pct", fees_pct);
    for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k);
    const s = p.toString();
    return s ? `?${s}` : "";
  };
  const last = proj.months[proj.months.length - 1];
  const planLabel = PLANS.find((pl) => pl.key === plan)?.label ?? plan;

  // Simulateur d'embauche (feu tricolore) : on compare la projection AVEC l'embauche
  // à la même SANS, pour isoler son impact sur la trésorerie.
  const projNoHire =
    hireCost > 0
      ? computeProjection(
          b,
          { plan, salaryMonthly, projSalaries, feesMonthly, feesPayoutPct, projFees, financeRate, financeMonths, punctualCA: projBoosts },
          period.referenceDate,
        )
      : null;
  // Tréso mini À PARTIR du mois d'embauche (le creux d'avant n'est pas imputable à l'embauche).
  const hireIdxTmp = proj.hireMonth ? proj.months.findIndex((m) => m.month === proj.hireMonth) : -1;
  const minCashFrom = (p: typeof proj) => {
    const from = hireIdxTmp >= 0 ? p.months.slice(hireIdxTmp) : p.months;
    return from.length ? Math.min(...from.map((m) => m.cash)) : p.milestones.minCash;
  };
  const minCashHire = minCashFrom(proj);
  const minCashNoHire = projNoHire ? minCashFrom(projNoHire) : minCashHire;
  const hireVerdict: "none" | "green" | "orange" | "red" =
    hireCost <= 0
      ? "none"
      : minCashHire < 0
        ? "red"
        : minCashHire < proj.cashFloor
          ? "orange"
          : "green";
  // Mois où l'EBITDA repasse au niveau d'avant embauche (la croissance absorbe le coût).
  const hireIdx = proj.hireMonth ? proj.months.findIndex((m) => m.month === proj.hireMonth) : -1;
  const preHireEbitda = hireIdx > 0 ? proj.months[hireIdx - 1].ebitda : (proj.months[0]?.ebitda ?? 0);
  const absorbMonth =
    hireIdx >= 0 ? (proj.months.find((m, i) => i >= hireIdx && m.ebitda >= preHireEbitda)?.month ?? null) : null;
  const HIRE_UI = {
    green: { border: "border-success/50", chip: "bg-success-soft text-success", dot: "🟢", label: "OUI — absorbable" },
    orange: { border: "border-[var(--warn)]/50", chip: "bg-[var(--warn)]/12 text-[var(--warn)]", dot: "🟠", label: "RISQUÉ" },
    red: { border: "border-danger/50", chip: "bg-danger-soft text-danger", dot: "🔴", label: "NON — intenable" },
    none: { border: "border-border", chip: "bg-surface-2 text-muted", dot: "⚪️", label: "à simuler" },
  }[hireVerdict];
  const hireReason =
    hireVerdict === "green"
      ? `La trésorerie reste au-dessus du plancher (${eurHT(proj.cashFloor)}) sur l’horizon.`
      : hireVerdict === "orange"
        ? `La trésorerie passe sous le plancher de sécurité (${eurHT(proj.cashFloor)}) mais reste positive — jouable en ralentissant la pose ou en décalant l'embauche.`
        : hireVerdict === "red"
          ? "La trésorerie deviendrait négative — pas tenable en l'état."
          : "Renseigne un coût chargé et un mois d'embauche ci-dessus pour voir si c'est tenable.";

  return (
    <>
      <AppHeader
        subtitle={`Projection — ${proj.months.length} mois (jusqu'à fin ${projEndYear})`}
        period={periodProps}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 flex flex-col gap-6">
        {/* Réglages */}
        <Card>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted mr-2">Plan :</span>
              {PLANS.map((pl) => (
                <a
                  key={pl.key}
                  href={qs({ plan: pl.key === "tendance" ? "" : pl.key })}
                  className={`rounded-lg px-3 py-1.5 text-sm border ${
                    plan === pl.key ? "bg-accent text-white border-accent" : "border-border hover:bg-accent-soft"
                  }`}
                >
                  {pl.label}
                </a>
              ))}
            </div>
            <form method="get" className="flex items-end gap-2 flex-wrap">
              {mois && <input type="hidden" name="mois" value={mois} />}
              {plan !== "tendance" && <input type="hidden" name="plan" value={plan} />}
              <label className="text-sm">
                <span className="text-muted block text-xs mb-1">Masse salariale de base €/mois</span>
                <input
                  type="number"
                  name="salaire"
                  min={0}
                  step="50"
                  defaultValue={salaire ?? ""}
                  placeholder={String(Math.round(proj.defaultSalary))}
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm w-28 text-right tabular-nums outline-none focus:border-accent"
                />
              </label>
              <label className="text-sm">
                <span className="text-muted block text-xs mb-1">Embauche — dès</span>
                <input
                  type="month"
                  name="embauche_mois"
                  defaultValue={hireMonth}
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent"
                />
              </label>
              <label className="text-sm">
                <span className="text-muted block text-xs mb-1">Coût chargé €/mois</span>
                <input
                  type="number"
                  name="embauche_cout"
                  min={0}
                  step="50"
                  defaultValue={hireCost || ""}
                  placeholder="0 = pas d'embauche"
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm w-36 text-right tabular-nums outline-none focus:border-accent"
                />
              </label>
              <label className="text-sm">
                <span className="text-muted block text-xs mb-1">Rému estimée — % EBITDA</span>
                <input
                  type="number"
                  name="fees_pct"
                  min={0}
                  max={100}
                  step="5"
                  defaultValue={fees_pct ?? ""}
                  placeholder="40"
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm w-24 text-right tabular-nums outline-none focus:border-accent"
                />
              </label>
              <label className="text-sm">
                <span className="text-muted block text-xs mb-1">Fees forfait €/mois (option)</span>
                <input
                  type="number"
                  name="fees"
                  min={0}
                  step="100"
                  defaultValue={feesMonthly || ""}
                  placeholder="0 = estimé"
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm w-32 text-right tabular-nums outline-none focus:border-accent"
                />
              </label>
              <label className="text-sm">
                <span className="text-muted block text-xs mb-1">Financement — taux %/an</span>
                <input
                  type="number"
                  name="fin_taux"
                  min={0}
                  step="0.1"
                  defaultValue={fin_taux ?? ""}
                  placeholder="4"
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm w-24 text-right tabular-nums outline-none focus:border-accent"
                />
              </label>
              <label className="text-sm">
                <span className="text-muted block text-xs mb-1">Financement — durée (mois)</span>
                <input
                  type="number"
                  name="fin_mois"
                  min={1}
                  step="1"
                  defaultValue={fin_mois ?? ""}
                  placeholder="60"
                  className="rounded-lg border border-border bg-surface px-2 py-1.5 text-sm w-28 text-right tabular-nums outline-none focus:border-accent"
                />
              </label>
              <button type="submit" className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-accent-soft">
                Appliquer
              </button>
            </form>
          </div>
          <p className="text-xs text-muted mt-3">
            Calé sur ta tendance : <strong>+{proj.pace} machine(s)/mois</strong> (tendance réelle{" "}
            {proj.paceTendance}/mois) · MRR {eurHT(proj.mrrPerMachine)}/machine · Nayax{" "}
            {eurHT(proj.nayaxLevel)}/mois · musée CA {eurHT(proj.museumRevenue)}/mois (net {eurHT(proj.museumNet)}) · coût variable{" "}
            {Math.round(proj.variablePct * 100)} % du récurrent · charges fixes {eurHT(proj.fixedRunRate)} ·
            valeur machine {eurHT(proj.capexPerMachine)} ·{" "}
            {proj.financeMachines ? (
              <>
                machines <strong>financées</strong> {proj.financeMonths} mois @{" "}
                {(proj.financeRate * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % → ≈{" "}
                <strong>{eurHT(proj.financePerMachine)}/mois/machine</strong> (aucune sortie cash à la pose ;
                modifiable ci-dessus selon le contrat)
              </>
            ) : (
              <>CAPEX cash à la pose</>
            )}{" "}
            · tréso départ {eurHT(proj.startCash)}. Auto-dérivé de l’historique ; plan, salaire et
            financement réglables.
          </p>
        </Card>

        {/* Simulateur d'embauche — feu tricolore */}
        <Card className={HIRE_UI.border}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <SectionTitle>Simuler une embauche</SectionTitle>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${HIRE_UI.chip}`}>
              <span aria-hidden>{HIRE_UI.dot}</span> {HIRE_UI.label}
            </span>
          </div>
          <p className="text-sm text-muted mt-1">{hireReason}</p>
          {hireVerdict !== "none" && (
            <div className="grid gap-4 sm:grid-cols-3 mt-4">
              <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
                <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted">Coût de l’embauche</div>
                <div className="font-display text-lg font-bold tnum mt-1.5">{eurHT(proj.hireCost)}/mois</div>
                <div className="text-xs text-muted mt-0.5">
                  chargé, dès {proj.hireMonth ? monthLabelLong(proj.hireMonth) : "—"}
                </div>
              </div>
              <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
                <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted">Tréso mini (horizon)</div>
                <div
                  className={`font-display text-lg font-bold tnum mt-1.5 ${
                    minCashHire < 0 ? "text-danger" : minCashHire < proj.cashFloor ? "text-[var(--warn)]" : "text-success"
                  }`}
                >
                  {eurHT(minCashHire)}
                </div>
                <div className="text-xs text-muted mt-0.5">sans embauche {eurHT(minCashNoHire)}</div>
              </div>
              <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
                <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted">EBITDA absorbé dès</div>
                <div className="font-display text-lg font-bold tnum mt-1.5">
                  {absorbMonth ? monthLabelLong(absorbMonth) : "au-delà de l’horizon"}
                </div>
                <div className="text-xs text-muted mt-0.5">la croissance recouvre le coût</div>
              </div>
            </div>
          )}
          <p className="text-xs text-muted mt-3">
            Règle l’embauche via « Coût chargé €/mois » et « Embauche — dès » ci-dessus.
            🟢 tenable · 🟠 tréso sous le plancher mais positive · 🔴 tréso négative.
          </p>
          <details className="mt-2 text-xs text-muted">
            <summary className="cursor-pointer font-medium text-foreground">Comment c’est calculé & pourquoi ça peut être risqué</summary>
            <div className="mt-2 space-y-1.5 leading-relaxed">
              <p>
                On lance <strong>deux projections sur l’horizon</strong> — avec et sans l’embauche, tout le reste
                identique — et on compare la <strong>trésorerie la plus basse à partir du mois d’embauche</strong>
                (le creux d’avant n’est pas imputable à l’embauche).
              </p>
              <p>
                Verdict vs le <strong>plancher de sécurité</strong> ({eurHT(proj.cashFloor)} = 1,5 × décaissements
                médians) : ≥ plancher → 🟢 · entre 0 et le plancher → 🟠 · négative → 🔴.
              </p>
              <p>
                <strong>Pourquoi tendu ici :</strong> tu pars déjà sous le plancher (tréso {eurHT(proj.startCash)}),
                le salaire coûte <strong>dès le 1ᵉʳ mois</strong> alors que la croissance qui l’absorbe n’arrive que
                {absorbMonth ? <> vers {monthLabelLong(absorbMonth)}</> : <> au-delà de l’horizon</>} — pendant ce
                décalage la tréso baisse et entame le coussin de sécurité. Leviers : décaler l’embauche, ralentir
                la pose, ou baisser le coût chargé (mi-temps / alternant / aide).
              </p>
            </div>
          </details>
        </Card>

        {/* Jalons */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Parc machines en fin de période"
            value={String(fleetEnd)}
            footer={<span>vs {fleetToday} aujourd’hui (parc réel)</span>}
          />
          <KpiCard
            label="EBITDA cumulé 2027"
            value={eurHT(proj.milestones.ebitda2027)}
            footer={<span>reste 2026 : {eurHT(proj.milestones.ebitda2026)}</span>}
          />
          <KpiCard
            label="Trésorerie minimale (horizon)"
            value={eurHT(proj.milestones.minCash)}
            footer={
              <span className={proj.milestones.belowFloor ? "text-danger" : "text-success"}>
                {monthLabelLong(proj.milestones.minCashMonth)} ·{" "}
                {proj.milestones.belowFloor ? "sous le plancher" : "au-dessus du plancher"}
              </span>
            }
          />
          <KpiCard
            label="Point mort couvert par le récurrent"
            value={proj.milestones.breakEvenMonth ? monthLabelLong(proj.milestones.breakEvenMonth) : "au-delà de l’horizon"}
            footer={<span>récurrent ≥ fixes + salaire + emprunts</span>}
          />
        </div>

        {/* Capacité de rémunération des fondateurs */}
        <Card className={proj.feesCapacity > 0 ? "border-accent/30" : "border-danger/40"}>
          <SectionTitle>Capacité de rémunération des fondateurs</SectionTitle>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-[28px] font-bold tnum text-foreground leading-none">
              {eurHT(proj.feesCapacity)}
              <span className="text-base font-semibold text-muted"> /mois</span>
            </span>
            <span className="text-sm text-muted">
              management fees soutenables <strong>dès maintenant</strong> (plan {planLabel}), en gardant
              la trésorerie ≥ plancher {eurHT(proj.cashFloor)} sur l’horizon.
            </span>
          </div>
          {proj.feesCapacity === 0 ? (
            <div className="text-sm text-danger mt-2 space-y-1">
              <p>
                La trésorerie est déjà sous le plancher : pas de rémunération possible dès maintenant
                sans l’entamer (le CAPEX de pose consomme le cash avant de le rembourser).
              </p>
              {proj.feesReboundMonth ? (
                <p className="text-foreground">
                  Elle repasse au-dessus du plancher en{" "}
                  <strong>{monthLabelLong(proj.feesReboundMonth)}</strong> :
                  {proj.feesCapacityAfter > 0 ? (
                    <>
                      {" "}capacité <strong>{eurHT(proj.feesCapacityAfter)}/mois</strong> à partir de là.
                    </>
                  ) : (
                    <> capacité encore nulle ensuite (la tréso replonge) — allège la pose.</>
                  )}
                </p>
              ) : (
                <p className="text-foreground">
                  Elle ne repasse pas au-dessus du plancher sur l’horizon à ce plan — passe en «&nbsp;Prudent&nbsp;»
                  pour dégager une capacité.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted mt-2">
              Fees constants tirés chaque mois. Lève-la en ralentissant la pose (plan Prudent),
              réduis-la en accélérant (Ambitieux). Simule un montant ci-dessus pour voir l’effet sur la
              courbe de trésorerie.
            </p>
          )}
          {feesMonthly > 0 && (
            <p className="text-xs mt-2 pt-2 border-t border-border">
              Simulation en cours : <strong>{eurHT(feesMonthly)}/mois</strong> → trésorerie minimale{" "}
              {eurHT(proj.milestones.minCash)} ({monthLabelLong(proj.milestones.minCashMonth)}){" "}
              {proj.milestones.belowFloor ? (
                <span className="text-danger font-medium">— sous le plancher ⚠️</span>
              ) : (
                <span className="text-success font-medium">— au-dessus du plancher ✓</span>
              )}
              .
            </p>
          )}
        </Card>

        {/* Rémunération dirigeants — mois par mois */}
        <Card>
          <SectionTitle>Rémunération dirigeants — mois par mois</SectionTitle>
          <p className="text-xs text-muted mb-3">
            Par défaut, la rému est <strong>estimée à {Math.round(proj.feesPayoutPct * 100)} % de l’EBITDA</strong>{" "}
            du mois, plafonnée pour garder la trésorerie ≥ plancher (le placeholder gris = l’estimation).
            Tu peux surcharger un mois précis. Total sur l’horizon : <strong>{eurHT(totalFees)}</strong>.
            Ça sort de la trésorerie (hors EBITDA).
          </p>
          <ProjFeeGrid rows={feeRows} disabled={!isKvConfigured()} />
        </Card>

        {/* Croissances ponctuelles */}
        <Card>
          <SectionTitle>Croissances ponctuelles (CA en plus)</SectionTitle>
          <p className="text-xs text-muted mb-3">
            L’activité n’est pas que linéaire : saisis un <strong>CA récurrent en plus</strong> à un mois
            donné (gros contrat). Le palier persiste, et les charges suivent (café/consommables +
            leasing des machines implicites).{" "}
            {totalBoost > 0 ? (
              <>
                <strong>+{eurHT(totalBoost)}/mois</strong> de CA ajouté(s) sur l’horizon.
              </>
            ) : (
              <>Aucun palier saisi — la projection suit la croissance linéaire du plan.</>
            )}
          </p>
          <ProjBoostGrid rows={boostRows} disabled={!isKvConfigured()} />
        </Card>

        {/* CA projeté */}
        <Card>
          <SectionTitle>Chiffre d’affaires projeté (récurrent · Nayax · musée + EBITDA)</SectionTitle>
          <ProjectionRevenueChart data={proj.months} />
        </Card>

        {/* MRR mensuel + CA annuel vs N-1 */}
        <Card>
          <SectionTitle>MRR mensuel & CA annuel (vs N-1)</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 mb-4">
            <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
              <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted">MRR mensuel (récurrent)</div>
              <div className="font-display text-lg font-bold tnum mt-1.5">{eurHT(mrrActual)}/mois</div>
              <div className="text-xs text-muted mt-0.5">
                aujourd’hui → <strong>{eurHT(mrrEnd)}/mois</strong> projeté fin {projEndYear}
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="text-sm w-full data-table data-table--compact">
              <thead>
                <tr className="text-muted text-left">
                  <th className="px-2 py-1 font-medium">Année</th>
                  <th className="px-2 py-1 font-medium text-right">CA total (HT)</th>
                  <th className="px-2 py-1 font-medium text-right">vs N-1</th>
                </tr>
              </thead>
              <tbody>
                {caYears.map((r) => (
                  <tr key={r.year} className="border-t border-border">
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {r.year}
                      {!r.full && <span className="text-muted"> · partiel ({r.months} m)</span>}
                      {r.hasProj && <span className="text-accent"> · projeté</span>}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(r.ca)}</td>
                    <td className="px-2 py-1.5 text-right">
                      {r.yoy == null ? <span className="text-muted">—</span> : <ChangeBadge value={r.yoy} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted mt-2">
            Réel (facturé) jusqu’au dernier mois complet, puis projeté. « vs N-1 » calculé seulement entre
            années complètes. Montants HT, tous canaux.
          </p>
        </Card>

        {/* Trésorerie projetée */}
        <Card className={proj.milestones.belowFloor ? "border-danger/50" : undefined}>
          <SectionTitle>Trésorerie projetée</SectionTitle>
          {proj.milestones.belowFloor && (
            <p className="text-sm text-danger font-medium -mt-1 mb-2">
              ⚠️ La trésorerie projetée descend à {eurHT(proj.milestones.minCash)} (
              {monthLabelLong(proj.milestones.minCashMonth)}), sous le plancher de {eurHT(proj.cashFloor)}.
              {proj.pace > 0 && !proj.financeMachines && (
                <> Le rythme de pose consomme du cash (CAPEX) avant de le rembourser.</>
              )}
            </p>
          )}
          <ProjectionCashChart data={proj.months} floor={proj.cashFloor} />
          <p className="text-xs text-muted mt-2">
            Départ {eurHT(proj.startCash)} · variation = EBITDA −{" "}
            {proj.financeMachines ? "mensualités de financement" : "CAPEX des poses"} − échéances d’emprunt.
            Fin de période : {eurHT(last.cash)}.
          </p>
        </Card>

        {/* Masse salariale projetée + impact embauche */}
        <Card>
          <SectionTitle>Masse salariale projetée (impact de l’embauche)</SectionTitle>
          <p className="text-xs text-muted mb-2">
            Base {eurHT(proj.salaryMonthly)}/mois
            {proj.hireCost > 0 && proj.hireMonth ? (
              <>
                {" "}+ embauche <strong>{eurHT(proj.hireCost)}/mois dès {monthLabelLong(proj.hireMonth)}</strong> (coût
                chargé) → {eurHT(proj.salaryMonthly + proj.hireCost)}/mois ensuite.
              </>
            ) : (
              <> · aucune embauche saisie (mets un coût chargé ci-dessus pour la simuler).</>
            )}
          </p>
          <div className="mb-4 border-b border-border pb-4">
            <div className="text-sm font-medium mb-1">Saisie mois par mois</div>
            <ProjSalaryGrid rows={salaryRows} disabled={!isKvConfigured()} />
          </div>
          <ProjectionSalaryChart data={proj.months} />
          <div className="overflow-x-auto mt-3">
            <table className="text-sm w-full data-table data-table--compact">
              <thead>
                <tr className="text-muted text-left">
                  <th className="px-2 py-1 font-medium">Mois</th>
                  <th className="px-2 py-1 font-medium text-right">CA</th>
                  <th className="px-2 py-1 font-medium text-right">Masse salariale</th>
                  <th className="px-2 py-1 font-medium text-right">EBITDA</th>
                  <th className="px-2 py-1 font-medium text-right">Trésorerie</th>
                </tr>
              </thead>
              <tbody>
                {proj.months.map((m) => {
                  const isHire = proj.hireMonth != null && m.month === proj.hireMonth;
                  return (
                    <tr key={m.month} className={`border-t border-border ${isHire ? "bg-accent-soft/50" : ""}`}>
                      <td className="px-2 py-1.5 capitalize whitespace-nowrap">
                        {monthLabelLong(m.month)}
                        {isHire && <span className="text-accent text-xs ml-1">● embauche</span>}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(m.caTotal)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(m.salary)}</td>
                      <td className={`px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${m.ebitda >= 0 ? "text-success" : "text-danger"}`}>
                        {eurHT(m.ebitda)}
                      </td>
                      <td className={`px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${m.cash < proj.cashFloor ? "text-danger" : ""}`}>
                        {eurHT(m.cash)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted mt-2">
            EBITDA après masse salariale et l’embauche. Regarde à quel mois la croissance du CA
            (récurrent) absorbe le coût : l’EBITDA repasse au niveau d’avant embauche.
          </p>
        </Card>

        <p className="text-xs text-muted text-center">
          Projection déterministe : ton plan (rythme de pose + masse salariale + embauche) pilote, le
          reste est extrapolé de l’historique. Café du musée dissocié. Montants HT.
        </p>
      </main>
    </>
  );
}

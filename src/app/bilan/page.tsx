import { AppHeader } from "@/components/AppHeader";
import { Card, SectionTitle } from "@/components/ui";
import { resolvePeriod } from "@/lib/period";
import { loadDashboard } from "@/lib/dashboard";
import { computeProjection } from "@/lib/projection";
import { projectBilanYear } from "@/lib/bilan";
import { getProjSalaries, getProjBoosts } from "@/lib/kv";
import { eurHT, monthLabelLong } from "@/lib/format";
import { BilanSection, DataFootnote } from "@/components/dashboardSections";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function BilanPage({
  searchParams,
}: {
  searchParams: Promise<{ mois?: string }>;
}) {
  const { mois } = await searchParams;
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
        <AppHeader subtitle="Bilan" period={periodProps} />
        <main className="mx-auto max-w-6xl px-4 py-10">
          <Card className="border-danger/40">
            <p className="text-sm text-muted">{b.message}</p>
          </Card>
        </main>
      </>
    );
  }

  // Projection du bilan sur les mois restants de l'année (plan tendance + saisies KV).
  const [projSalaries, projBoosts] = await Promise.all([getProjSalaries(), getProjBoosts()]);
  const proj = computeProjection(
    b,
    { plan: "tendance", salaryMonthly: 0, projSalaries, punctualCA: projBoosts },
    period.referenceDate,
  );
  const yearProj = projectBilanYear(
    b.bilan,
    proj.months.map((m) => ({ month: m.month, ca: m.caTotal, ebitda: m.ebitda })),
    b.config,
  );
  const t = yearProj.totals;
  const lastActual = b.bilan.months[b.bilan.months.length - 1]?.month ?? null;
  const cell = "px-2 py-1.5 text-right tabular-nums whitespace-nowrap";

  return (
    <>
      <AppHeader subtitle={`Bilan ${b.bilan.year}`} period={periodProps} />
      <main className="mx-auto max-w-6xl px-4 py-6 flex flex-col gap-6">
        <BilanSection b={b} />

        {yearProj.firstProjected && (
          <Card>
            <SectionTitle>Année pleine {b.bilan.year} — réel + projeté</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-3 mb-4">
              <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
                <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted">CA {b.bilan.year} (est.)</div>
                <div className="font-display text-lg font-bold tnum mt-1.5">{eurHT(t.ca)}</div>
              </div>
              <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
                <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted">EBITDA {b.bilan.year} (est.)</div>
                <div className="font-display text-lg font-bold tnum mt-1.5">{eurHT(t.ebitda)}</div>
              </div>
              <div className="rounded-xl bg-surface-2 border border-border px-3.5 py-3">
                <div className="text-[10.5px] font-medium uppercase tracking-[0.05em] text-muted">Résultat net {b.bilan.year} (est.)</div>
                <div className={`font-display text-lg font-bold tnum mt-1.5 ${t.resultNet >= 0 ? "text-success" : "text-danger"}`}>
                  {eurHT(t.resultNet)}
                </div>
                <div className="text-xs text-muted mt-0.5">après IS {eurHT(t.isTax)}</div>
              </div>
            </div>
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
                  {yearProj.months.map((r) => (
                    <tr key={r.month} className={`border-t border-border ${r.projected ? "text-muted" : ""}`}>
                      <td className="px-2 py-1.5 capitalize whitespace-nowrap">
                        {monthLabelLong(r.month)}
                        {r.projected && <span className="text-accent text-xs ml-1">· proj.</span>}
                      </td>
                      <td className={cell}>{eurHT(r.ca)}</td>
                      <td className={cell}>{eurHT(r.ebitda)}</td>
                      <td className={`${cell} text-muted`}>−{eurHT(r.amortization)}</td>
                      <td className={cell}>{eurHT(r.operatingResult)}</td>
                      <td className={`${cell} text-muted`}>−{eurHT(r.interest)}</td>
                      <td className={cell}>{eurHT(r.resultBeforeTax)}</td>
                      <td className={`${cell} text-muted`}>−{eurHT(r.isTax)}</td>
                      <td className={`${cell} ${r.resultNet >= 0 ? "" : "text-danger"}`}>{eurHT(r.resultNet)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-border-strong font-semibold">
                    <td className="px-2 py-1.5 whitespace-nowrap">Année {b.bilan.year}</td>
                    <td className={cell}>{eurHT(t.ca)}</td>
                    <td className={cell}>{eurHT(t.ebitda)}</td>
                    <td className={cell}>−{eurHT(t.amortization)}</td>
                    <td className={cell}>{eurHT(t.operatingResult)}</td>
                    <td className={cell}>−{eurHT(t.interest)}</td>
                    <td className={cell}>{eurHT(t.resultBeforeTax)}</td>
                    <td className={cell}>−{eurHT(t.isTax)}</td>
                    <td className={cell}>{eurHT(t.resultNet)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted mt-2">
              Réel jusqu’à {lastActual ? monthLabelLong(lastActual) : "—"}, puis <strong>projeté</strong> (plan
              tendance) : EBITDA de la projection, amortissements &amp; intérêts en run-rate du dernier mois,
              IS au barème télescopé. Café du musée s’arrête fin septembre. Estimation, non contractuelle.
            </p>
          </Card>
        )}

        <DataFootnote b={b} />
      </main>
    </>
  );
}

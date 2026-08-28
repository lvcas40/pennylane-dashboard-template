import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { resolvePeriod } from "@/lib/period";
import { loadDashboard } from "@/lib/dashboard";
import { monthLabelLong } from "@/lib/format";
import {
  StarSection,
  OverviewCards,
  OverviewAlerts,
  DataFootnote,
} from "@/components/dashboardSections";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function DashboardPage({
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
        <AppHeader period={periodProps} />
        <main className="mx-auto max-w-6xl px-4 py-10">
          <Card className="border-danger/40">
            <h1 className="font-semibold text-danger">Configuration requise</h1>
            <p className="text-sm text-muted mt-2">{b.message}</p>
          </Card>
        </main>
      </>
    );
  }

  const monthTxt = monthLabelLong(b.d.referenceMonth);
  const subtitle = period.isPartial ? `Mois en cours : ${monthTxt} (incomplet)` : `Vue d’ensemble — ${monthTxt}`;

  return (
    <>
      <AppHeader subtitle={subtitle} period={periodProps} />
      <main className="mx-auto max-w-6xl px-4 py-6 flex flex-col gap-6">
        {period.isPartial && (
          <p className="text-xs text-muted -mb-2">
            ⚠️ {monthTxt} est en cours : les montants du mois ne sont pas définitifs.
          </p>
        )}
        <StarSection b={b} />
        <OverviewCards b={b} />
        <OverviewAlerts b={b} />
        <DataFootnote b={b} />
      </main>
    </>
  );
}

import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { resolvePeriod } from "@/lib/period";
import { loadDashboard } from "@/lib/dashboard";
import { monthLabelLong } from "@/lib/format";
import {
  RevenueTopKpis,
  CaTotalKpis,
  StackedRevenueSection,
  TopClientsSection,
  RetentionSection,
  CacSection,
  SubscriptionsSection,
  DataFootnote,
} from "@/components/dashboardSections";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function RevenusPage({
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
        <AppHeader subtitle="Revenus" period={periodProps} />
        <main className="mx-auto max-w-6xl px-4 py-10">
          <Card className="border-danger/40">
            <p className="text-sm text-muted">{b.message}</p>
          </Card>
        </main>
      </>
    );
  }
  const monthTxt = monthLabelLong(b.d.referenceMonth);
  return (
    <>
      <AppHeader subtitle={`Revenus — ${monthTxt}`} period={periodProps} />
      <main className="mx-auto max-w-6xl px-4 py-6 flex flex-col gap-6">
        {period.isPartial && (
          <p className="text-xs text-muted -mb-2">⚠️ {monthTxt} est en cours : montants non définitifs.</p>
        )}
        <RevenueTopKpis b={b} />
        <CaTotalKpis b={b} />
        <StackedRevenueSection b={b} />
        <TopClientsSection b={b} />
        <RetentionSection b={b} />
        <CacSection b={b} />
        <SubscriptionsSection b={b} />
        <DataFootnote b={b} />
      </main>
    </>
  );
}

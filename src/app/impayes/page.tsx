import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { ImpayesTable } from "@/components/ImpayesTable";
import { loadClassifiedInvoices } from "@/lib/load";
import { computeReceivableItems } from "@/lib/kpis";
import { resolvePeriod } from "@/lib/period";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function ImpayesPage({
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
  const result = await loadClassifiedInvoices();

  if (result.status === "error") {
    return (
      <>
        <AppHeader period={periodProps} />
        <main className="mx-auto max-w-6xl px-4 py-10">
          <Card className="border-danger/40">
            <h1 className="font-semibold text-danger">Configuration requise</h1>
            <p className="text-sm text-muted mt-2">{result.message}</p>
          </Card>
        </main>
      </>
    );
  }

  // Même date de référence que le reste du dashboard : le partage retard/à échoir
  // est ainsi cohérent avec l'écran d'ensemble.
  const items = computeReceivableItems(result.invoices, period.referenceDate);
  const year = period.selectedMonth.slice(0, 4);

  return (
    <>
      <AppHeader subtitle={`Factures ${year} émises non encore encaissées`} period={periodProps} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-lg font-semibold mb-4">Impayés — créances clientes {year}</h1>
        <ImpayesTable items={items} />
      </main>
    </>
  );
}

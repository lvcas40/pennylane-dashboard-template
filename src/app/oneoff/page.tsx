import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { OneoffTable } from "@/components/OneoffTable";
import { loadClassifiedInvoices } from "@/lib/load";
import { computeOneoffItems } from "@/lib/kpis";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function OneoffPage() {
  const result = await loadClassifiedInvoices();

  if (result.status === "error") {
    return (
      <>
        <AppHeader />
        <main className="mx-auto max-w-6xl px-4 py-10">
          <Card className="border-danger/40">
            <h1 className="font-semibold text-danger">Configuration requise</h1>
            <p className="text-sm text-muted mt-2">{result.message}</p>
          </Card>
        </main>
      </>
    );
  }

  const items = computeOneoffItems(result.invoices);

  return (
    <>
      <AppHeader subtitle="Détail des ventes / prestations one-off" />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-lg font-semibold mb-4">One-off — détail</h1>
        <OneoffTable items={items} />
      </main>
    </>
  );
}

import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { MachinesTable } from "@/components/MachinesTable";
import { loadClassifiedInvoices } from "@/lib/load";
import { computeMachineSaleItems } from "@/lib/kpis";
import { getMachineCosts, isKvConfigured } from "@/lib/kv";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function MachinesPage() {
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

  const costs = await getMachineCosts();
  const items = computeMachineSaleItems(result.invoices, costs);
  const kvOk = isKvConfigured();

  return (
    <>
      <AppHeader subtitle="Machines vendues comptant — coût d’achat & marge" />
      <main className="mx-auto max-w-6xl px-4 py-6 flex flex-col gap-4">
        <div>
          <h1 className="text-lg font-semibold">Machines vendues comptant</h1>
          <p className="text-sm text-muted mt-1">
            Saisis le <strong>coût d’achat HT</strong> de chaque machine revendue. Ce coût est
            compté en coût des ventes (EBITDA), sert à la marge machines, et retire la machine du
            CAPEX amorti.
          </p>
        </div>
        {!kvOk && (
          <Card className="border-danger/40">
            <p className="text-sm text-muted">
              Stockage KV non configuré : saisie désactivée (mêmes variables que « À classer »).
            </p>
          </Card>
        )}
        <MachinesTable items={items} disabled={!kvOk} />
      </main>
    </>
  );
}

import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { FournisseursTable } from "@/components/FournisseursTable";
import { loadClassifiedInvoices } from "@/lib/load";
import { getSupplierInvoices } from "@/lib/data";
import { computeSupplierRows } from "@/lib/charges";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function FournisseursPage() {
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

  const rows = computeSupplierRows(getSupplierInvoices());

  return (
    <>
      <AppHeader subtitle="Fournisseurs — charges sur 12 mois glissants" />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-lg font-semibold mb-4">Fournisseurs</h1>
        <FournisseursTable rows={rows} />
      </main>
    </>
  );
}

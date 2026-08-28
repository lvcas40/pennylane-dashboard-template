import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { ClasserTable } from "@/components/ClasserTable";
import { loadClassifiedInvoices } from "@/lib/load";
import { computeAmbiguousItems } from "@/lib/kpis";
import { getLineOverrides, isKvConfigured } from "@/lib/kv";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function ClasserPage() {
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

  const overrides = await getLineOverrides();
  const items = computeAmbiguousItems(result.invoices, overrides);
  const kvOk = isKvConfigured();

  return (
    <>
      <AppHeader subtitle="Lignes douteuses à classer manuellement" />
      <main className="mx-auto max-w-6xl px-4 py-6 flex flex-col gap-4">
        <div>
          <h1 className="text-lg font-semibold">À classer</h1>
          <p className="text-sm text-muted mt-1">
            Ces lignes portent un nom de machine pour un montant moyen : ce peut être une{" "}
            <strong>vente</strong> (one-off) ou une <strong>conso café</strong>. Par défaut elles
            sont comptées en <strong>café</strong>. Choisissez la bonne catégorie — le choix est
            mémorisé et appliqué partout.
          </p>
        </div>

        {!kvOk && (
          <Card className="border-danger/40">
            <p className="text-sm text-muted">
              Le stockage des choix (Vercel KV) n’est pas encore configuré : les menus sont
              désactivés. Ajoutez un store KV sur Vercel puis les variables{" "}
              <code>KV_REST_API_URL</code> et <code>KV_REST_API_TOKEN</code>.
            </p>
          </Card>
        )}

        <ClasserTable items={items} disabled={!kvOk} />
      </main>
    </>
  );
}

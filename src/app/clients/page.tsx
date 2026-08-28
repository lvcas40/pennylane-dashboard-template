import { AppHeader } from "@/components/AppHeader";
import { Card, SectionTitle } from "@/components/ui";
import { ClientsTable } from "@/components/ClientsTable";
import { loadClassifiedInvoices } from "@/lib/load";
import { computeClientRows } from "@/lib/kpis";
import { getClientStatuses } from "@/lib/kv";
import { eurHT } from "@/lib/format";
import type { ClientStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STATUS_LABEL: Record<ClientStatus, string> = {
  actif: "Actif",
  resilie: "Résilié",
  pause: "En pause",
  trou: "Trou de facturation",
  ponctuel: "Ponctuel",
};

function Ventilation({
  title,
  rows,
  total,
}: {
  title: string;
  rows: { label: string; count: number; ca: number }[];
  total: number;
}) {
  return (
    <Card>
      <SectionTitle>{title}</SectionTitle>
      <table className="text-sm w-full mt-1 data-table">
        <thead>
          <tr className="text-muted text-left">
            <th className="font-medium px-2 py-1">Typologie</th>
            <th className="font-medium px-2 py-1 text-right">Clients</th>
            <th className="font-medium px-2 py-1 text-right">CA 12 mois</th>
            <th className="font-medium px-2 py-1 text-right">Part</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-border">
              <td className="px-2 py-1.5">{r.label}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{r.count}</td>
              <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{eurHT(r.ca)}</td>
              <td className="px-2 py-1.5 text-right tabular-nums text-muted">
                {total > 0 ? Math.round((r.ca / total) * 100) : 0} %
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export default async function ClientsPage() {
  const [result, statuses] = await Promise.all([loadClassifiedInvoices(), getClientStatuses()]);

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

  const rows = computeClientRows(result.invoices);
  const total12m = rows.reduce((a, r) => a + r.total12m, 0);

  // Ventilation par type de contrat.
  const byTypeMap = new Map<string, { count: number; ca: number }>();
  for (const r of rows) {
    const e = byTypeMap.get(r.contractType) ?? { count: 0, ca: 0 };
    e.count += 1;
    e.ca += r.total12m;
    byTypeMap.set(r.contractType, e);
  }
  const byType = [...byTypeMap.entries()]
    .map(([label, e]) => ({ label, ...e }))
    .sort((a, b) => b.ca - a.ca);

  // Ventilation par statut.
  const byStatusMap = new Map<ClientStatus, { count: number; ca: number }>();
  for (const r of rows) {
    const st = statuses[String(r.customerId)] ?? "actif";
    const e = byStatusMap.get(st) ?? { count: 0, ca: 0 };
    e.count += 1;
    e.ca += r.total12m;
    byStatusMap.set(st, e);
  }
  const byStatus = [...byStatusMap.entries()]
    .map(([st, e]) => ({ label: STATUS_LABEL[st], ...e }))
    .sort((a, b) => b.ca - a.ca);

  return (
    <>
      <AppHeader subtitle="Tous les clients — 12 mois glissants" />
      <main className="mx-auto max-w-6xl px-4 py-6 flex flex-col gap-6">
        <h1 className="text-lg font-semibold">Clients</h1>
        <div className="grid gap-6 lg:grid-cols-2">
          <Ventilation title="Par type de contrat" rows={byType} total={total12m} />
          <Ventilation title="Par statut" rows={byStatus} total={total12m} />
        </div>
        <ClientsTable rows={rows} />
      </main>
    </>
  );
}

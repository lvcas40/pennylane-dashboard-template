import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui";
import { ConfigForm } from "@/components/ConfigForm";
import { CcaReconcile } from "@/components/CcaReconcile";
import { ClientStatusTable } from "@/components/ClientStatusTable";
import { getConfig, getCcaReconciliation, getClientStatuses, isKvConfigured } from "@/lib/kv";
import { getCashflow } from "@/lib/data";
import { loadClassifiedInvoices } from "@/lib/load";
import { computeClientRows } from "@/lib/kpis";
import { monthLabelLong } from "@/lib/format";

export const dynamic = "force-dynamic";

// 12 mois glissants (jusqu'au mois en cours) pour la saisie de la masse salariale.
function trailingMonths(n: number): string[] {
  const now = new Date();
  const base = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const idx = base - i;
    out.push(`${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`);
  }
  return out;
}

export default async function ConfigPage() {
  const [config, ccaReconciliation, clientStatuses, invRes] = await Promise.all([
    getConfig(),
    getCcaReconciliation(),
    getClientStatuses(),
    loadClassifiedInvoices(),
  ]);
  const kvOk = isKvConfigured();
  const candidates = getCashflow().associateCandidates ?? [];

  // Roster clients pour l'attribution des statuts (passés à zéro en tête).
  const clientRows = (invRes.status === "ok" ? computeClientRows(invRes.invoices) : [])
    .map((r) => ({
      customerId: r.customerId,
      name: r.name,
      total12m: r.total12m,
      lastMonthAmount: r.lastMonthAmount,
      droppedToZero: r.lastMonthAmount <= 0 && r.total12m > 0,
    }))
    .sort((a, b) => Number(b.droppedToZero) - Number(a.droppedToZero) || b.total12m - a.total12m);
  const associates = config.associates?.length
    ? config.associates
    : [
        { name: "Associé 1", balance: 0, asOf: "" },
        { name: "Associé 2", balance: 0, asOf: "" },
      ];

  // Postes : ceux enregistrés, sinon déduits des données, sinon 2 postes par défaut.
  const fromData = new Set<string>();
  for (const v of Object.values(config.salaries ?? {})) {
    if (v && typeof v === "object") for (const k of Object.keys(v)) fromData.add(k);
  }
  let posts = config.salaryPosts?.length
    ? config.salaryPosts
    : fromData.size
      ? [...fromData]
      : ["Activité principale", "Point de vente"];

  // Grille mois -> { poste -> montant } (migration de l'ancien format à plat).
  const months = trailingMonths(12).map((m) => {
    const raw = config.salaries?.[m];
    const values: Record<string, number | ""> = {};
    for (const p of posts) values[p] = "";
    if (typeof raw === "number") values[posts[0]] = raw; // ancien total -> 1er poste
    else if (raw && typeof raw === "object")
      for (const [p, val] of Object.entries(raw)) values[p] = val;
    return { month: m, label: monthLabelLong(m), values };
  });

  return (
    <>
      <AppHeader subtitle="Configuration — masse salariale & emprunts" />
      <main className="mx-auto max-w-3xl px-4 py-6 flex flex-col gap-4">
        <h1 className="text-lg font-semibold">Configuration</h1>
        <p className="text-sm text-muted">
          Ces montants (saisis à la main) alimentent l’EBITDA, le point mort, l’indicateur star et
          le bloc crédit. Modifiable à tout moment, y compris rétroactivement.
        </p>

        {!kvOk && (
          <Card className="border-danger/40">
            <p className="text-sm text-muted">
              Stockage KV non configuré : le formulaire est en lecture seule. Ajoutez le store KV
              sur Vercel (mêmes variables que la page « À classer »).
            </p>
          </Card>
        )}

        <ConfigForm
          months={months}
          posts={posts}
          loans={config.loans}
          provisionalMuseumSalary={config.provisionalMuseumSalary ?? 0}
          associates={associates}
          cashFloor={config.cashFloor ?? 0}
          cacTarget={config.cacTarget ?? 0}
          machinesPurchased={config.machinesPurchased ?? 0}
          acquisitionSpend={config.acquisitionSpend ?? {}}
          salaryAidMonthly={config.salaryAidMonthly ?? 0}
          salaryAidFrom={config.salaryAidFrom ?? ""}
          salaryAidUntil={config.salaryAidUntil ?? ""}
          loanInterestRate={config.loanInterestRate ?? 0.04}
          isReducedRate={config.isReducedRate ?? true}
          disabled={!kvOk}
        />

        <Card>
          <h2 className="font-semibold text-sm mb-1">Rapprochement des remboursements CCA</h2>
          <p className="text-xs text-muted mb-3">
            Virements bancaires sortants candidats. Marque ceux qui correspondent à un remboursement
            de compte courant et attribue-les à l’associé : ils réduiront son solde.
          </p>
          <CcaReconcile
            candidates={candidates}
            associateNames={associates.map((a) => a.name).filter(Boolean)}
            reconciliation={ccaReconciliation}
            disabled={!kvOk}
          />
        </Card>

        <Card>
          <h2 className="font-semibold text-sm mb-1">Statuts clients</h2>
          <p className="text-xs text-muted mb-3">
            Qualifie chaque client pour fiabiliser le churn et la rétention. Alimente les futurs
            KPI (NRR, churn, LTV).
          </p>
          <ClientStatusTable rows={clientRows} statuses={clientStatuses} disabled={!kvOk} />
        </Card>
      </main>
    </>
  );
}

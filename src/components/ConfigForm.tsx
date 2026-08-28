"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { AssociateAccount, Loan } from "@/lib/types";

type MonthRow = { month: string; label: string; values: Record<string, number | ""> };

export function ConfigForm({
  months,
  posts: initialPosts,
  loans: initialLoans,
  provisionalMuseumSalary: initialProv,
  associates: initialAssociates,
  cashFloor: initialCashFloor,
  cacTarget: initialCacTarget,
  machinesPurchased: initialMachines,
  acquisitionSpend: initialAcquisition,
  salaryAidMonthly: initialSalaryAid,
  salaryAidFrom: initialSalaryAidFrom,
  salaryAidUntil: initialSalaryAidUntil,
  loanInterestRate: initialLoanRate,
  isReducedRate: initialIsReduced,
  disabled,
}: {
  months: MonthRow[];
  posts: string[];
  loans: Loan[];
  provisionalMuseumSalary: number;
  associates: AssociateAccount[];
  cashFloor: number;
  cacTarget: number;
  machinesPurchased: number;
  acquisitionSpend: Record<string, number>;
  salaryAidMonthly: number;
  salaryAidFrom: string;
  salaryAidUntil: string;
  loanInterestRate: number;
  isReducedRate: boolean;
  disabled: boolean;
}) {
  const router = useRouter();
  const [posts, setPosts] = useState<string[]>(initialPosts.length ? initialPosts : ["Salaires"]);
  // grille : mois -> tableau de montants (index aligné sur posts)
  const [grid, setGrid] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      months.map((m) => [
        m.month,
        (initialPosts.length ? initialPosts : ["Salaires"]).map((p) =>
          m.values[p] === "" || m.values[p] == null ? "" : String(m.values[p]),
        ),
      ]),
    ),
  );
  const [loans, setLoans] = useState<Loan[]>(initialLoans);
  const [associates, setAssociates] = useState<AssociateAccount[]>(
    initialAssociates.length ? initialAssociates : [{ name: "Associé 1", balance: 0, asOf: "" }, { name: "Associé 2", balance: 0, asOf: "" }],
  );
  const [provMuseum, setProvMuseum] = useState<string>(initialProv ? String(initialProv) : "");
  const [salaryAid, setSalaryAid] = useState<string>(initialSalaryAid ? String(initialSalaryAid) : "");
  const [salaryAidFrom, setSalaryAidFrom] = useState<string>(initialSalaryAidFrom || "");
  const [salaryAidUntil, setSalaryAidUntil] = useState<string>(initialSalaryAidUntil || "");
  const [loanRatePct, setLoanRatePct] = useState<string>(initialLoanRate ? String(Math.round(initialLoanRate * 1000) / 10) : "4");
  const [isReduced, setIsReduced] = useState<boolean>(initialIsReduced);
  const [cashFloor, setCashFloor] = useState<string>(initialCashFloor ? String(initialCashFloor) : "");
  const [cacTarget, setCacTarget] = useState<string>(initialCacTarget ? String(initialCacTarget) : "");
  const [machines, setMachines] = useState<string>(initialMachines ? String(initialMachines) : "");
  const [acquisition, setAcquisition] = useState<Record<string, string>>(() =>
    Object.fromEntries(months.map((m) => [m.month, initialAcquisition?.[m.month] ? String(initialAcquisition[m.month]) : ""])),
  );
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [saving, startTransition] = useTransition();

  function setCell(month: string, i: number, val: string) {
    setGrid((g) => ({ ...g, [month]: g[month].map((v, k) => (k === i ? val : v)) }));
  }
  function renamePost(i: number, name: string) {
    setPosts((ps) => ps.map((p, k) => (k === i ? name : p)));
  }
  function addPost() {
    setPosts((ps) => [...ps, `Poste ${ps.length + 1}`]);
    setGrid((g) => Object.fromEntries(Object.entries(g).map(([m, arr]) => [m, [...arr, ""]])));
  }
  function removePost(i: number) {
    setPosts((ps) => ps.filter((_, k) => k !== i));
    setGrid((g) => Object.fromEntries(Object.entries(g).map(([m, arr]) => [m, arr.filter((_, k) => k !== i)])));
  }

  function setLoan(i: number, patch: Partial<Loan>) {
    setLoans((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  }
  function addLoan() {
    setLoans((ls) => [...ls, { name: "", monthly: 0, remainingCapital: 0, endDate: "" }]);
  }
  function removeLoan(i: number) {
    setLoans((ls) => ls.filter((_, k) => k !== i));
  }

  function setAssociate(i: number, patch: Partial<AssociateAccount>) {
    setAssociates((as) => as.map((a, k) => (k === i ? { ...a, ...patch } : a)));
  }
  function addAssociate() {
    setAssociates((as) => [...as, { name: "", balance: 0, asOf: "" }]);
  }
  function removeAssociate(i: number) {
    setAssociates((as) => as.filter((_, k) => k !== i));
  }

  const monthTotal = (month: string) =>
    (grid[month] ?? []).reduce((a, v) => a + (Number(v) || 0), 0);

  async function save() {
    setStatus("idle");
    const cleanPosts = posts.map((p) => p.trim()).filter(Boolean);
    const salaries: Record<string, Record<string, number>> = {};
    for (const m of months) {
      const arr = grid[m.month] ?? [];
      const byPost: Record<string, number> = {};
      posts.forEach((p, i) => {
        const n = Number(arr[i]);
        if (p.trim() && arr[i] !== "" && Number.isFinite(n) && n > 0) byPost[p.trim()] = n;
      });
      if (Object.keys(byPost).length) salaries[m.month] = byPost;
    }
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          salaries,
          salaryPosts: cleanPosts,
          loans,
          provisionalMuseumSalary: Number(provMuseum) || 0,
          associates: associates
            .map((a) => ({ name: a.name.trim(), balance: Number(a.balance) || 0, asOf: a.asOf }))
            .filter((a) => a.name),
          cashFloor: Number(cashFloor) || 0,
          cacTarget: Number(cacTarget) || 0,
          machinesPurchased: Number(machines) || 0,
          salaryAidMonthly: Number(salaryAid) || 0,
          salaryAidFrom: salaryAidFrom || "",
          salaryAidUntil: salaryAidUntil || "",
          loanInterestRate: (Number(loanRatePct) || 0) / 100,
          isReducedRate: isReduced,
          acquisitionSpend: Object.fromEntries(
            Object.entries(acquisition)
              .map(([m, v]) => [m, Number(v) || 0])
              .filter(([, v]) => (v as number) > 0),
          ),
        }),
      });
      if (!res.ok) throw new Error();
      setStatus("saved");
      startTransition(() => router.refresh());
    } catch {
      setStatus("error");
    }
  }

  const inputCls =
    "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-accent disabled:opacity-50";

  return (
    <div className="flex flex-col gap-6">
      {/* Masse salariale ventilée par poste */}
      <section className="bg-surface border border-border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <h2 className="font-semibold text-sm">Masse salariale mensuelle par poste (€)</h2>
          <button
            type="button"
            onClick={addPost}
            disabled={disabled}
            className="rounded-lg border border-border px-2.5 py-1 text-sm hover:bg-accent-soft disabled:opacity-50"
          >
            + Poste
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="text-sm border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="text-left text-muted font-medium px-1">Mois</th>
                {posts.map((p, i) => (
                  <th key={i} className="px-1">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={p}
                        disabled={disabled}
                        onChange={(e) => renamePost(i, e.target.value)}
                        className={`${inputCls} w-32`}
                      />
                      <button
                        type="button"
                        onClick={() => removePost(i)}
                        disabled={disabled}
                        title="Supprimer ce poste"
                        className="text-danger text-xs px-1 disabled:opacity-50"
                      >
                        ✕
                      </button>
                    </div>
                  </th>
                ))}
                <th className="text-right text-muted font-medium px-2">Total</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <td className="text-muted whitespace-nowrap px-1 capitalize">{m.label}</td>
                  {posts.map((_, i) => (
                    <td key={i} className="px-1">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        disabled={disabled}
                        value={grid[m.month]?.[i] ?? ""}
                        onChange={(e) => setCell(m.month, i, e.target.value)}
                        placeholder="0"
                        className={`${inputCls} w-28 text-right tabular-nums`}
                      />
                    </td>
                  ))}
                  <td className="text-right tabular-nums px-2 whitespace-nowrap">
                    {monthTotal(m.month).toLocaleString("fr-FR")} €
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted mt-2">
          Un poste par colonne (ex. « Activité principale », « Point de vente »). Le total alimente l’EBITDA et
          le point mort.
        </p>

        <div className="mt-4 pt-3 border-t border-border flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-sm font-medium">Salaire provisoire — café du musée (€/mois)</div>
            <div className="text-xs text-muted">
              Intérim non encore facturé. Utilisé (marqué « provisoire ») pour les mois sans poste
              « musée » saisi.
            </div>
          </div>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            disabled={disabled}
            value={provMuseum}
            onChange={(e) => setProvMuseum(e.target.value)}
            placeholder="0"
            className={`${inputCls} w-32 text-right tabular-nums`}
          />
        </div>

        <div className="mt-4 pt-3 border-t border-border flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="text-sm font-medium">Aide à l’emploi — activité principale (€/mois)</div>
            <div className="text-xs text-muted">
              En déduction de la masse salariale, du mois de début au mois de fin (inclus). Fin vide =
              court indéfiniment.
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              disabled={disabled}
              value={salaryAid}
              onChange={(e) => setSalaryAid(e.target.value)}
              placeholder="0"
              className={`${inputCls} w-24 text-right tabular-nums`}
            />
            <label className="text-xs text-muted flex items-center gap-1">
              du
              <input
                type="month"
                disabled={disabled}
                value={salaryAidFrom}
                onChange={(e) => setSalaryAidFrom(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="text-xs text-muted flex items-center gap-1">
              au
              <input
                type="month"
                disabled={disabled}
                value={salaryAidUntil}
                onChange={(e) => setSalaryAidUntil(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>
        </div>
      </section>

      {/* Emprunts */}
      <section className="bg-surface border border-border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm">Emprunts</h2>
          <button
            type="button"
            onClick={addLoan}
            disabled={disabled}
            className="rounded-lg border border-border px-2.5 py-1 text-sm hover:bg-accent-soft disabled:opacity-50"
          >
            + Ajouter
          </button>
        </div>
        {loans.length === 0 && <p className="text-sm text-muted">Aucun emprunt saisi.</p>}
        <div className="flex flex-col gap-3">
          {loans.map((l, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto_auto] items-center">
              <input
                type="text"
                placeholder="Nom"
                disabled={disabled}
                value={l.name}
                onChange={(e) => setLoan(i, { name: e.target.value })}
                className={inputCls}
              />
              <input
                type="number"
                placeholder="Mensualité"
                disabled={disabled}
                value={l.monthly || ""}
                onChange={(e) => setLoan(i, { monthly: Number(e.target.value) || 0 })}
                className={`${inputCls} w-28 text-right tabular-nums`}
              />
              <input
                type="number"
                placeholder="Capital dû"
                disabled={disabled}
                value={l.remainingCapital || ""}
                onChange={(e) => setLoan(i, { remainingCapital: Number(e.target.value) || 0 })}
                className={`${inputCls} w-32 text-right tabular-nums`}
              />
              <input
                type="number"
                step="0.01"
                placeholder="Taux %"
                title="Taux d'intérêt annuel (%)"
                disabled={disabled}
                value={l.interestRate ? Math.round(l.interestRate * 10000) / 100 : ""}
                onChange={(e) => setLoan(i, { interestRate: (Number(e.target.value) || 0) / 100 })}
                className={`${inputCls} w-20 text-right tabular-nums`}
              />
              <input
                type="month"
                disabled={disabled}
                value={l.endDate}
                onChange={(e) => setLoan(i, { endDate: e.target.value })}
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => removeLoan(i)}
                disabled={disabled}
                className="text-danger text-sm px-2 hover:underline disabled:opacity-50"
              >
                Suppr.
              </button>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted mt-2">
          Mensualité = capital + intérêts. « Capital dû » et « Fin » servent au suivi du crédit.
        </p>
      </section>

      {/* Comptes courants d'associés */}
      <section className="bg-surface border border-border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm">Comptes courants d’associés</h2>
          <button
            type="button"
            onClick={addAssociate}
            disabled={disabled}
            className="rounded-lg border border-border px-2.5 py-1 text-sm hover:bg-accent-soft disabled:opacity-50"
          >
            + Associé
          </button>
        </div>
        {associates.length === 0 && <p className="text-sm text-muted">Aucun associé saisi.</p>}
        <div className="flex flex-col gap-3">
          {associates.map((a, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] items-center">
              <input
                type="text"
                placeholder="Nom de l'associé"
                disabled={disabled}
                value={a.name}
                onChange={(e) => setAssociate(i, { name: e.target.value })}
                className={inputCls}
              />
              <input
                type="number"
                placeholder="Solde dû (€)"
                disabled={disabled}
                value={a.balance || ""}
                onChange={(e) => setAssociate(i, { balance: Number(e.target.value) || 0 })}
                className={`${inputCls} w-36 text-right tabular-nums`}
              />
              <input
                type="date"
                title="Date de mise à jour du solde"
                disabled={disabled}
                value={a.asOf}
                onChange={(e) => setAssociate(i, { asOf: e.target.value })}
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => removeAssociate(i)}
                disabled={disabled}
                className="text-danger text-sm px-2 hover:underline disabled:opacity-50"
              >
                Suppr.
              </button>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted mt-2">
          Solde restant dû par la société à l’associé, à la <strong>date de mise à jour</strong>. Les
          remboursements (virements sortants) se rapprochent ci-dessous et réduisent le solde.
        </p>
      </section>

      {/* Trésorerie & capacité de pose */}
      <section className="bg-surface border border-border rounded-2xl p-4">
        <h2 className="font-semibold text-sm mb-3">Trésorerie &amp; capacité de pose</h2>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-sm font-medium">Plancher de trésorerie (€)</div>
              <div className="text-xs text-muted">
                Seuil d’alerte. Vide = auto (1,5 × décaissements d’exploitation médians de l’année).
              </div>
            </div>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="100"
              disabled={disabled}
              value={cashFloor}
              onChange={(e) => setCashFloor(e.target.value)}
              placeholder="auto"
              className={`${inputCls} w-36 text-right tabular-nums`}
            />
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-sm font-medium">CAC cible (€/client)</div>
              <div className="text-xs text-muted">
                Seuil d’alerte acquisition (vert si CAC en dessous). Vide = 800 par défaut.
              </div>
            </div>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="50"
              disabled={disabled}
              value={cacTarget}
              onChange={(e) => setCacTarget(e.target.value)}
              placeholder="800"
              className={`${inputCls} w-36 text-right tabular-nums`}
            />
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-sm font-medium">Nb de machines achetées (surcharge)</div>
              <div className="text-xs text-muted">
                Pour le CAPEX moyen/machine. Vide = détecté automatiquement (factures JURA/EVOCA).
              </div>
            </div>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step="1"
              disabled={disabled}
              value={machines}
              onChange={(e) => setMachines(e.target.value)}
              placeholder="auto"
              className={`${inputCls} w-36 text-right tabular-nums`}
            />
          </div>
        </div>
      </section>

      {/* Dépenses d'acquisition (CAC) */}
      <section className="bg-surface border border-border rounded-2xl p-4">
        <h2 className="font-semibold text-sm mb-1">Dépenses d’acquisition (CAC)</h2>
        <p className="text-xs text-muted mb-3">
          Ads, salons, commissions apporteurs — par mois. Alimente le CAC et le ratio LTV/CAC.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {months.map((m) => (
            <label key={m.month} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted capitalize truncate">{m.label}</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="10"
                disabled={disabled}
                value={acquisition[m.month] ?? ""}
                onChange={(e) => setAcquisition((a) => ({ ...a, [m.month]: e.target.value }))}
                placeholder="0"
                className={`${inputCls} w-28 text-right tabular-nums`}
              />
            </label>
          ))}
        </div>
      </section>

      {/* Fiscalité & emprunts (bilan) */}
      <section className="bg-surface border border-border rounded-2xl p-4">
        <h2 className="font-semibold text-sm mb-3">Fiscalité &amp; emprunts (bilan)</h2>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-sm font-medium">Taux d’intérêt annuel moyen des emprunts</div>
              <div className="text-xs text-muted">Sert à estimer la part intérêts (résultat avant impôt).</div>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.1"
                disabled={disabled}
                value={loanRatePct}
                onChange={(e) => setLoanRatePct(e.target.value)}
                className={`${inputCls} w-24 text-right tabular-nums`}
              />
              <span className="text-sm text-muted">%/an</span>
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 flex-wrap cursor-pointer">
            <div>
              <div className="text-sm font-medium">Taux réduit d’IS 15 % applicable</div>
              <div className="text-xs text-muted">
                SAS détenue ≥ 75 % par des personnes physiques (ou holdings transparentes) — à confirmer
                avec le comptable. Sinon IS à 25 %.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={disabled}
              checked={isReduced}
              onChange={(e) => setIsReduced(e.target.checked)}
              className="h-5 w-5"
            />
          </label>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={disabled || saving}
          className="rounded-lg bg-accent text-white px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
        {status === "saved" && <span className="text-sm text-success">Enregistré ✓</span>}
        {status === "error" && <span className="text-sm text-danger">Échec de l’enregistrement.</span>}
      </div>
    </div>
  );
}

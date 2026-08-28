import { NextResponse } from "next/server";
import { isKvConfigured, setConfig } from "@/lib/kv";
import type { AppConfig, AssociateAccount, Loan } from "@/lib/types";

// POST /api/config — enregistre la config manuelle (masse salariale + emprunts).
export async function POST(request: Request) {
  if (!isKvConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Stockage KV non configuré." },
      { status: 503 },
    );
  }
  let body: Partial<AppConfig>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON invalide." }, { status: 400 });
  }

  // Salaires ventilés : mois -> { poste -> montant }. On ne garde que les postes > 0.
  const salaries: Record<string, Record<string, number>> = {};
  for (const [month, byPost] of Object.entries(body.salaries ?? {})) {
    if (!/^\d{4}-\d{2}$/.test(month) || !byPost || typeof byPost !== "object") continue;
    const clean: Record<string, number> = {};
    for (const [post, v] of Object.entries(byPost as Record<string, unknown>)) {
      const n = Number(v);
      if (post.trim() && Number.isFinite(n) && n > 0) clean[post.trim()] = Math.round(n * 100) / 100;
    }
    if (Object.keys(clean).length) salaries[month] = clean;
  }
  const salaryPosts = (Array.isArray(body.salaryPosts) ? body.salaryPosts : [])
    .map((s) => String(s).trim())
    .filter(Boolean);
  const loans: Loan[] = (Array.isArray(body.loans) ? body.loans : [])
    .map((l) => {
      const rate = Number((l as { interestRate?: unknown })?.interestRate);
      return {
        name: String(l?.name ?? "").trim(),
        monthly: Number(l?.monthly) || 0,
        remainingCapital: Number(l?.remainingCapital) || 0,
        endDate: String(l?.endDate ?? "").trim(),
        ...(Number.isFinite(rate) && rate > 0 && rate < 1 ? { interestRate: rate } : {}),
      };
    })
    .filter((l) => l.name && l.monthly > 0);

  const pms = Number((body as { provisionalMuseumSalary?: unknown }).provisionalMuseumSalary);
  const provisionalMuseumSalary = Number.isFinite(pms) && pms > 0 ? Math.round(pms * 100) / 100 : undefined;

  // Comptes courants d'associés : { nom, solde, date de MAJ }.
  const associates: AssociateAccount[] = (Array.isArray(body.associates) ? body.associates : [])
    .map((a) => ({
      name: String(a?.name ?? "").trim(),
      balance: Math.round((Number(a?.balance) || 0) * 100) / 100,
      asOf: String(a?.asOf ?? "").trim(),
    }))
    .filter((a) => a.name);

  const cf = Number((body as { cashFloor?: unknown }).cashFloor);
  const cashFloor = Number.isFinite(cf) && cf > 0 ? Math.round(cf * 100) / 100 : undefined;
  const ct = Number((body as { cacTarget?: unknown }).cacTarget);
  const cacTarget = Number.isFinite(ct) && ct > 0 ? Math.round(ct * 100) / 100 : undefined;
  const mp = Number((body as { machinesPurchased?: unknown }).machinesPurchased);
  const machinesPurchased = Number.isFinite(mp) && mp > 0 ? Math.round(mp) : undefined;

  // Dépenses d'acquisition mensuelles (Ads, salons, apporteurs) : mois -> € (> 0).
  const acquisitionSpend: Record<string, number> = {};
  for (const [month, v] of Object.entries((body as { acquisitionSpend?: Record<string, unknown> }).acquisitionSpend ?? {})) {
    const n = Number(v);
    if (/^\d{4}-\d{2}$/.test(month) && Number.isFinite(n) && n > 0) acquisitionSpend[month] = Math.round(n * 100) / 100;
  }

  const sa = Number((body as { salaryAidMonthly?: unknown }).salaryAidMonthly);
  const salaryAidMonthly = Number.isFinite(sa) && sa > 0 ? Math.round(sa * 100) / 100 : undefined;
  const safRaw = String((body as { salaryAidFrom?: unknown }).salaryAidFrom ?? "").trim();
  const salaryAidFrom = /^\d{4}-\d{2}$/.test(safRaw) ? safRaw : undefined;
  const sauRaw = String((body as { salaryAidUntil?: unknown }).salaryAidUntil ?? "").trim();
  const salaryAidUntil = /^\d{4}-\d{2}$/.test(sauRaw) ? sauRaw : undefined;

  const lir = Number((body as { loanInterestRate?: unknown }).loanInterestRate);
  const loanInterestRate = Number.isFinite(lir) && lir >= 0 && lir < 1 ? lir : undefined;
  const isReducedRate =
    typeof (body as { isReducedRate?: unknown }).isReducedRate === "boolean"
      ? (body as { isReducedRate: boolean }).isReducedRate
      : undefined;

  try {
    await setConfig({ salaries, salaryPosts, loans, provisionalMuseumSalary, associates, cashFloor, cacTarget, machinesPurchased, acquisitionSpend, salaryAidMonthly, salaryAidFrom, salaryAidUntil, loanInterestRate, isReducedRate });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Écriture KV impossible." }, { status: 502 });
  }
}

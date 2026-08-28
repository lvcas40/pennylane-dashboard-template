import { NextResponse } from "next/server";
import { isKvConfigured, setProjFee } from "@/lib/kv";

// POST /api/proj-fee — fixe la rémunération dirigeants projetée d'un mois.
// Body : { month: "2026-11", amount: number | null }.
export async function POST(request: Request) {
  if (!isKvConfigured()) {
    return NextResponse.json({ ok: false, error: "Stockage KV non configuré." }, { status: 503 });
  }
  let body: { month?: unknown; amount?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON invalide." }, { status: 400 });
  }
  const month = String(body.month ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ ok: false, error: "Mois invalide." }, { status: 400 });
  const amount = body.amount == null || body.amount === "" ? null : Number(body.amount);
  if (amount != null && !Number.isFinite(amount))
    return NextResponse.json({ ok: false, error: "Montant invalide." }, { status: 400 });
  try {
    await setProjFee(month, amount);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Écriture KV impossible." }, { status: 502 });
  }
}

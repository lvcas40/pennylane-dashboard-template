import { NextResponse } from "next/server";
import { isKvConfigured, setProjBoost } from "@/lib/kv";

// POST /api/proj-boost — fixe le nombre de machines ajoutées ponctuellement un mois.
// Body : { month: "2027-03", machines: number | null }.
export async function POST(request: Request) {
  if (!isKvConfigured()) {
    return NextResponse.json({ ok: false, error: "Stockage KV non configuré." }, { status: 503 });
  }
  let body: { month?: unknown; machines?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON invalide." }, { status: 400 });
  }
  const month = String(body.month ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ ok: false, error: "Mois invalide." }, { status: 400 });
  const machines = body.machines == null || body.machines === "" ? null : Number(body.machines);
  if (machines != null && !Number.isFinite(machines))
    return NextResponse.json({ ok: false, error: "Nombre invalide." }, { status: 400 });
  try {
    await setProjBoost(month, machines);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Écriture KV impossible." }, { status: 502 });
  }
}

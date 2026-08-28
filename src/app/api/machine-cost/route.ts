import { NextResponse } from "next/server";
import { isKvConfigured, setMachineCost } from "@/lib/kv";

// POST /api/machine-cost — enregistre le coût d'achat d'une machine vendue comptant.
// Body : { key: string, costHT: number }
export async function POST(request: Request) {
  if (!isKvConfigured()) {
    return NextResponse.json({ ok: false, error: "Stockage KV non configuré." }, { status: 503 });
  }
  let body: { key?: unknown; costHT?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON invalide." }, { status: 400 });
  }
  const key = typeof body.key === "string" ? body.key : "";
  const costHT = Number(body.costHT);
  if (!key || !Number.isFinite(costHT) || costHT < 0) {
    return NextResponse.json({ ok: false, error: "Paramètres invalides." }, { status: 400 });
  }
  try {
    await setMachineCost(key, costHT);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Écriture KV impossible." }, { status: 502 });
  }
}

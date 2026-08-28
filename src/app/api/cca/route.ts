import { NextResponse } from "next/server";
import { isKvConfigured, setCcaReconciliation } from "@/lib/kv";

// POST /api/cca — marque (ou retire) une transaction comme « remboursement CCA ».
// Body : { txnId: string, associate: string | null }.
export async function POST(request: Request) {
  if (!isKvConfigured()) {
    return NextResponse.json({ ok: false, error: "Stockage KV non configuré." }, { status: 503 });
  }
  let body: { txnId?: unknown; associate?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON invalide." }, { status: 400 });
  }
  const txnId = String(body.txnId ?? "").trim();
  if (!txnId) return NextResponse.json({ ok: false, error: "txnId manquant." }, { status: 400 });
  const associate = body.associate ? String(body.associate).trim() : null;
  try {
    await setCcaReconciliation(txnId, associate);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Écriture KV impossible." }, { status: 502 });
  }
}

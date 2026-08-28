import { NextResponse } from "next/server";
import { isKvConfigured, setClientStatus } from "@/lib/kv";
import type { ClientStatus } from "@/lib/types";

const VALID = new Set<ClientStatus>(["actif", "resilie", "pause", "trou", "ponctuel"]);

// POST /api/client-status — attribue un statut commercial à un client.
// Body : { customerId: string|number, status: ClientStatus }.
export async function POST(request: Request) {
  if (!isKvConfigured()) {
    return NextResponse.json({ ok: false, error: "Stockage KV non configuré." }, { status: 503 });
  }
  let body: { customerId?: unknown; status?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON invalide." }, { status: 400 });
  }
  const customerId = String(body.customerId ?? "").trim();
  if (!customerId) return NextResponse.json({ ok: false, error: "customerId manquant." }, { status: 400 });
  const status = String(body.status ?? "") as ClientStatus;
  if (!VALID.has(status)) return NextResponse.json({ ok: false, error: "Statut invalide." }, { status: 400 });
  try {
    await setClientStatus(customerId, status);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Écriture KV impossible." }, { status: 502 });
  }
}

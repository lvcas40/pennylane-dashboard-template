import { NextResponse } from "next/server";
import { isKvConfigured, setLineOverride } from "@/lib/kv";
import type { LineCategory } from "@/lib/types";

const VALID = new Set<LineCategory>(["location", "cafe", "oneoff"]);

// POST /api/classify — enregistre le choix de catégorie d'une ligne douteuse.
// Body : { key: string, category: "location" | "cafe" | "oneoff" }
export async function POST(request: Request) {
  if (!isKvConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Stockage KV non configuré (KV_REST_API_URL / KV_REST_API_TOKEN)." },
      { status: 503 },
    );
  }
  let body: { key?: unknown; category?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON invalide." }, { status: 400 });
  }
  const key = typeof body.key === "string" ? body.key : "";
  const category = body.category as LineCategory;
  if (!key || !VALID.has(category)) {
    return NextResponse.json({ ok: false, error: "Paramètres invalides." }, { status: 400 });
  }
  try {
    await setLineOverride(key, category);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Écriture KV impossible." }, { status: 502 });
  }
}

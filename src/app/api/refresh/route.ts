import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { PENNYLANE_CACHE_TAG, clearInvoicesMemo } from "@/lib/data";

// POST /api/refresh — force le rechargement des données Pennylane (bouton « Actualiser »).
export async function POST() {
  clearInvoicesMemo();
  revalidateTag(PENNYLANE_CACHE_TAG, "max");
  return NextResponse.json({ ok: true, refreshedAt: new Date().toISOString() });
}

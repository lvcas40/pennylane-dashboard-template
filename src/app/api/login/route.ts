import { NextResponse } from "next/server";
import { AUTH_COOKIE, sessionToken, isValidPassword, passwordConfigured } from "@/lib/auth";

// POST /api/login  { password }  -> pose le cookie de session si le mot de passe
// correspond à un utilisateur.
export async function POST(request: Request) {
  if (!passwordConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Aucun mot de passe n'est configuré." },
      { status: 500 },
    );
  }

  let submitted = "";
  try {
    const body = await request.json();
    submitted = typeof body?.password === "string" ? body.password : "";
  } catch {
    submitted = "";
  }

  if (!isValidPassword(submitted)) {
    return NextResponse.json({ ok: false, error: "Mot de passe incorrect." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, await sessionToken(submitted), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 jours
  });
  return res;
}

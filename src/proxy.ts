import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE, expectedTokens } from "@/lib/auth";

// Proxy (ex-« middleware » en Next < 16) : protège tout le dashboard.
// Toute requête sans cookie valide est redirigée vers /login.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLogin = pathname === "/login";

  const cookie = request.cookies.get(AUTH_COOKIE)?.value;
  const tokens = await expectedTokens();
  const authed = Boolean(cookie) && tokens.includes(cookie as string);

  if (!authed && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname !== "/" ? `?from=${encodeURIComponent(pathname)}` : "";
    return NextResponse.redirect(url);
  }

  if (authed && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // On applique le proxy partout SAUF : la route de connexion/déconnexion,
  // les fichiers statiques Next et le favicon.
  matcher: ["/((?!api/login|api/logout|_next/static|_next/image|favicon.ico).*)"],
};

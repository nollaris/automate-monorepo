import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function isJwtExpired(token: string | undefined): boolean {
  if (!token) return true;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    const payload = JSON.parse(jsonPayload);
    if (!payload.exp) return false;
    return Date.now() >= payload.exp * 1000;
  } catch {
    return true;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Bypass internal Next.js routes, static files, and api routes
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname === "/_not-found" ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const accessToken = request.cookies.get("access_token")?.value;
  const refreshToken = request.cookies.get("refresh_token")?.value;
  const isAuthPage = pathname.startsWith("/login");

  const isAccessValid = Boolean(accessToken && !isJwtExpired(accessToken));
  const isRefreshValid = Boolean(refreshToken && !isJwtExpired(refreshToken));
  const hasActiveSession = isAccessValid || isRefreshValid;

  if (isAuthPage) {
    // Only an access token counts here: a refresh-only session that the server
    // rejected would otherwise redirect /login -> / -> /login forever.
    if (isAccessValid) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    // Clean up any stale expired cookies on login page
    const response = NextResponse.next();
    if (accessToken && !isAccessValid) {
      response.cookies.delete("access_token");
    }
    if (refreshToken && !isRefreshValid) {
      response.cookies.delete("refresh_token");
    }
    return response;
  }

  // Protected pages: allow if either access_token is valid OR refresh_token exists & is valid
  // (client AuthContext / authFetch will silently refresh expired access_token)
  if (!hasActiveSession) {
    const loginUrl = new URL("/login", request.url);
    const response = NextResponse.redirect(loginUrl);
    if (accessToken) {
      response.cookies.delete("access_token");
    }
    if (refreshToken) {
      response.cookies.delete("refresh_token");
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - _not-found
     * - static asset extensions
     */
    "/((?!api|_next/static|_next/image|_not-found|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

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

  const hasAccessCookie = Boolean(request.cookies.get("access_token")?.value);
  const hasRefreshCookie = Boolean(request.cookies.get("refresh_token")?.value);
  const hasSessionCookie = hasAccessCookie || hasRefreshCookie;
  const isAuthPage = pathname.startsWith("/login");

  if (isAuthPage) {
    // Allow /login to render; AuthContext redirects after server-verified /api/v1/auth/me
    return NextResponse.next();
  }

  // Protected pages: require at least one HttpOnly session cookie;
  // actual signature & session validity are enforced by FastAPI.
  if (!hasSessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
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

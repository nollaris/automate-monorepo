import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function getServerApiBaseUrl(): string {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
}

function isJwtExpiredOrExpiringSoon(token: string, skewSeconds = 30): boolean {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return true;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== "number") return true;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return payload.exp <= nowSeconds + skewSeconds;
  } catch {
    return true;
  }
}

function mergeCookieHeader(
  existingHeader: string,
  setCookieHeaders: string[],
): string {
  const cookieMap = new Map<string, string>();
  if (existingHeader) {
    for (const part of existingHeader.split(";")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      cookieMap.set(
        trimmed.slice(0, eqIdx).trim(),
        trimmed.slice(eqIdx + 1).trim(),
      );
    }
  }
  for (const raw of setCookieHeaders) {
    const pair = raw.split(";")[0]?.trim();
    if (!pair) continue;
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx).trim();
    const value = pair.slice(eqIdx + 1).trim();
    if (!value || /max-age=0/i.test(raw)) {
      cookieMap.delete(name);
    } else {
      cookieMap.set(name, value);
    }
  }
  return Array.from(cookieMap.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function appendSetCookies(
  response: NextResponse,
  setCookieHeaders: string[],
): void {
  for (const cookie of setCookieHeaders) {
    response.headers.append("set-cookie", cookie);
  }
}

export async function proxy(request: NextRequest) {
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

  const accessToken = request.cookies.get("access_token")?.value ?? "";
  const refreshToken = request.cookies.get("refresh_token")?.value ?? "";
  const hasSessionCookie = Boolean(accessToken || refreshToken);
  const isAuthPage = pathname.startsWith("/login");

  if (isAuthPage) {
    // Allow /login to render; AuthContext redirects after server-verified /api/v1/auth/me
    return NextResponse.next();
  }

  if (!hasSessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Refresh once in proxy before SSR whenever access_token is missing or near expiry.
  // Unlike Server Components, proxy can attach Set-Cookie to the browser response
  // AND forward the updated Cookie header to downstream Server Components.
  const needsRefresh =
    Boolean(refreshToken) &&
    (!accessToken || isJwtExpiredOrExpiringSoon(accessToken));

  if (needsRefresh) {
    const existingCookieHeader = request.headers.get("cookie") || "";
    const forwardedFor = request.headers.get("x-forwarded-for");

    try {
      const refreshRes = await fetch(
        `${getServerApiBaseUrl()}/api/v1/auth/refresh`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(existingCookieHeader ? { Cookie: existingCookieHeader } : {}),
            ...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}),
          },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        },
      );

      const setCookies = refreshRes.headers.getSetCookie();

      if (refreshRes.ok) {
        const requestHeaders = new Headers(request.headers);
        const updatedCookieHeader = mergeCookieHeader(
          existingCookieHeader,
          setCookies,
        );
        if (updatedCookieHeader) {
          requestHeaders.set("cookie", updatedCookieHeader);
        }
        const response = NextResponse.next({
          request: { headers: requestHeaders },
        });
        appendSetCookies(response, setCookies);
        return response;
      }

      if (refreshRes.status === 401 || refreshRes.status === 403) {
        const redirectRes = NextResponse.redirect(
          new URL("/login", request.url),
        );
        appendSetCookies(redirectRes, setCookies);
        return redirectRes;
      }
      // Transient 429 / 5xx: preserve cookies and let the request proceed
    } catch {
      // Transient network error: preserve cookies and let the request proceed
    }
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

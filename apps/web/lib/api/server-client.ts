import { cookies } from "next/headers";
import { extractErrorMessage } from "./client";

export function getServerApiBaseUrl(): string {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
}

function buildCookieHeader(
  entries: Array<{ name: string; value: string }>,
): string {
  return entries.map(({ name, value }) => `${name}=${value}`).join("; ");
}

function mergeSetCookies(
  existing: Array<{ name: string; value: string }>,
  setCookieHeaders: string[],
): string {
  const cookieMap = new Map<string, string>();
  for (const { name, value } of existing) {
    cookieMap.set(name, value);
  }
  for (const raw of setCookieHeaders) {
    const pair = raw.split(";")[0]?.trim();
    if (!pair) continue;
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx).trim();
    const value = pair.slice(eqIdx + 1).trim();
    cookieMap.set(name, value);
  }
  return Array.from(cookieMap.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

export interface ServerFetchResult<T> {
  data: T | null;
  error: string | null;
  status: number;
}

export async function serverApiFetch<T>(
  path: string,
): Promise<ServerFetchResult<T>> {
  const cookieStore = await cookies();
  const cookieEntries = cookieStore.getAll().map((c) => ({
    name: c.name,
    value: c.value,
  }));
  const cookieHeader = buildCookieHeader(cookieEntries);
  const baseUrl = getServerApiBaseUrl();
  const targetUrl = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;

  const doFetch = (cookieStr: string) =>
    fetch(targetUrl, {
      method: "GET",
      headers: {
        ...(cookieStr ? { Cookie: cookieStr } : {}),
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

  try {
    let res = await doFetch(cookieHeader);

    if (
      res.status === 401 &&
      cookieEntries.some((c) => c.name === "refresh_token")
    ) {
      try {
        const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        });

        if (refreshRes.ok) {
          const setCookies = refreshRes.headers.getSetCookie();
          const updatedCookieHeader = mergeSetCookies(
            cookieEntries,
            setCookies,
          );
          res = await doFetch(updatedCookieHeader);
        }
      } catch {
        // Fall through with original 401 response
      }
    }

    const payload = (await res.json().catch(() => null)) as
      ({ data?: T } & Record<string, unknown>) | null;

    if (!res.ok) {
      return {
        data: null,
        error: extractErrorMessage(payload, `Request failed (${res.status})`),
        status: res.status,
      };
    }

    const resolvedData =
      payload && typeof payload === "object" && "data" in payload
        ? (payload.data ?? null)
        : (payload as T | null);

    return {
      data: resolvedData ?? null,
      error: null,
      status: res.status,
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Upstream API unavailable",
      status: 502,
    };
  }
}

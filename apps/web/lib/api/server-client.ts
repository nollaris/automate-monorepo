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

export interface ServerEnvelopeResult<T, M = Record<string, unknown>> {
  data: T | null;
  meta: M | null;
  error: string | null;
  status: number;
}

export function buildServerQueryString(
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

async function fetchWithRefresh(path: string): Promise<Response> {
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
        const updatedCookieHeader = mergeSetCookies(cookieEntries, setCookies);
        res = await doFetch(updatedCookieHeader);
      }
    } catch {
      // Fall through with original 401 response
    }
  }

  return res;
}

export async function serverApiFetchEnvelope<T, M = Record<string, unknown>>(
  path: string,
): Promise<ServerEnvelopeResult<T, M>> {
  try {
    const res = await fetchWithRefresh(path);
    const payload = (await res.json().catch(() => null)) as
      ({ data?: T; meta?: M } & Record<string, unknown>) | null;

    if (!res.ok) {
      return {
        data: null,
        meta: null,
        error: extractErrorMessage(payload, `ส่งคำขอไม่สำเร็จ (${res.status})`),
        status: res.status,
      };
    }

    const resolvedData =
      payload && typeof payload === "object" && "data" in payload
        ? (payload.data ?? null)
        : (payload as T | null);

    const resolvedMeta =
      payload && typeof payload === "object" && "meta" in payload
        ? (payload.meta ?? null)
        : null;

    return {
      data: resolvedData ?? null,
      meta: resolvedMeta ?? null,
      error: null,
      status: res.status,
    };
  } catch (err) {
    return {
      data: null,
      meta: null,
      error:
        err instanceof Error
          ? err.message
          : "ไม่สามารถเชื่อมต่อ API ได้ กรุณาลองใหม่อีกครั้ง",
      status: 502,
    };
  }
}

export async function serverApiFetch<T>(
  path: string,
): Promise<ServerFetchResult<T>> {
  const result = await serverApiFetchEnvelope<T>(path);
  return {
    data: result.data,
    error: result.error,
    status: result.status,
  };
}

import { createApiClient } from "@repo/api-client";
import type { User } from "@/types/domain";

export const API_BASE = "";

interface ApiErrorShape {
  error?: { message?: string };
  detail?: string | Array<{ msg?: string }>;
  message?: string;
}

export class ApiHttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
  }
}

export function extractErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const err = data as ApiErrorShape;
  if (err.error?.message) return err.error.message;
  if (typeof err.detail === "string") return err.detail;
  if (Array.isArray(err.detail) && err.detail.length > 0) {
    return err.detail.map((d) => d.msg || JSON.stringify(d)).join(", ");
  }
  if (err.message) return err.message;
  return fallback;
}

export function clearLegacyLocalAuth(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");
  }
}

let refreshPromise: Promise<User | null> | null = null;

export async function requestRefreshToken(): Promise<User | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error("Refresh token invalid or expired");
      }

      const data = (await res.json()) as {
        data?: { user?: User } & Partial<User>;
        user?: User;
      };
      const user: User | null =
        data.data?.user ||
        (data.data?.id ? (data.data as User) : null) ||
        data.user ||
        null;

      clearLegacyLocalAuth();
      return user;
    } catch {
      if (typeof window !== "undefined") {
        try {
          await fetch(`${API_BASE}/api/v1/auth/logout`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
          });
        } catch {
          // ignore
        }
        clearLegacyLocalAuth();
        window.dispatchEvent(new CustomEvent("auth:expired"));
      }
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

const DATA_TABLE_PATH =
  /\/api\/v1\/(logs|requests|requests\/summary|requests\/filters)\/?$/;
const DATA_TABLE_MAX_CALLS = 50;
const DATA_TABLE_WINDOW_MS = 10_000;
const dataTableCallTimes: number[] = [];

function abortError(): Error {
  return new DOMException("The operation was aborted.", "AbortError");
}

async function waitForDataTableSlot(
  url: string,
  init: RequestInit,
): Promise<void> {
  const method = (init.method || "GET").toUpperCase();
  if (method !== "GET") return;
  let pathname: string;
  try {
    pathname = new URL(url, "http://localhost").pathname;
  } catch {
    return;
  }
  if (!DATA_TABLE_PATH.test(pathname)) return;

  for (;;) {
    if (init.signal?.aborted) throw abortError();
    const now = Date.now();
    while (
      dataTableCallTimes.length > 0 &&
      now - dataTableCallTimes[0]! >= DATA_TABLE_WINDOW_MS
    ) {
      dataTableCallTimes.shift();
    }
    if (dataTableCallTimes.length < DATA_TABLE_MAX_CALLS) {
      dataTableCallTimes.push(now);
      return;
    }
    const wait = DATA_TABLE_WINDOW_MS - (now - dataTableCallTimes[0]!) + 10;
    await new Promise<void>((resolve) => setTimeout(resolve, wait));
  }
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  await waitForDataTableSlot(url, init);
  const headers = new Headers(
    init.headers || (input instanceof Request ? input.headers : undefined),
  );

  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let res = await fetch(input, {
    ...init,
    headers,
    credentials: "include",
  });

  if (
    res.status === 401 &&
    !url.includes("/auth/login") &&
    !url.includes("/auth/refresh")
  ) {
    const refreshedUser = await requestRefreshToken();
    if (refreshedUser) {
      const retryHeaders = new Headers(
        init.headers || (input instanceof Request ? input.headers : undefined),
      );
      if (
        !retryHeaders.has("Content-Type") &&
        !(init.body instanceof FormData)
      ) {
        retryHeaders.set("Content-Type", "application/json");
      }
      res = await fetch(input, {
        ...init,
        headers: retryHeaders,
        credentials: "include",
      });
    }
  }

  return res;
}

export const apiClient = createApiClient({
  baseUrl: API_BASE,
  fetch: authFetch,
});

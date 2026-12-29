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

export const AUTH_CHANNEL_NAME = "automate-auth";
const AUTH_REFRESH_LOCK_NAME = "automate-auth-refresh";
const LAST_REFRESH_STORAGE_KEY = "automate:last-auth-refresh-at";
const RECENT_REFRESH_DEDUPE_MS = 10_000;

export type AuthBroadcastMessage =
  | { type: "refreshed"; user: User | null; at: number }
  | { type: "expired"; at: number }
  | { type: "logout"; at: number };

export function broadcastAuthEvent(message: AuthBroadcastMessage): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    channel.postMessage(message);
    channel.close();
  } catch {
    // ignore BroadcastChannel failures in restricted environments
  }
}

function getLastRefreshTimestamp(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(LAST_REFRESH_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function markRefreshSucceeded(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LAST_REFRESH_STORAGE_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

let refreshPromise: Promise<User | null> | null = null;

async function performRefreshRequest(
  startedAt: number,
): Promise<User | null> {
  // If another tab completed a refresh after we queued on the Web Lock,
  // avoid rotating the brand-new refresh token again; fetch /me instead.
  if (getLastRefreshTimestamp() >= startedAt - 1000) {
    try {
      const meRes = await fetch(`${API_BASE}/api/v1/auth/me`, {
        method: "GET",
        credentials: "include",
      });
      if (meRes.ok) {
        const meData = (await meRes.json()) as { data?: User };
        if (meData.data?.id) {
          return meData.data;
        }
      }
    } catch {
      // fall through to refresh call
    }
  }

  // Also avoid redundant rotation if another tab refreshed very recently.
  if (Date.now() - getLastRefreshTimestamp() < RECENT_REFRESH_DEDUPE_MS) {
    try {
      const meRes = await fetch(`${API_BASE}/api/v1/auth/me`, {
        method: "GET",
        credentials: "include",
      });
      if (meRes.ok) {
        const meData = (await meRes.json()) as { data?: User };
        if (meData.data?.id) {
          return meData.data;
        }
      }
    } catch {
      // fall through to refresh call
    }
  }

  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
    });

    if (res.status === 401 || res.status === 403) {
      if (typeof window !== "undefined") {
        clearLegacyLocalAuth();
        broadcastAuthEvent({ type: "expired", at: Date.now() });
        window.dispatchEvent(new CustomEvent("auth:expired"));
      }
      return null;
    }

    if (!res.ok) {
      // Transient 429 / 5xx: DO NOT logout or revoke the user's valid session.
      return null;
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
    markRefreshSucceeded();
    broadcastAuthEvent({ type: "refreshed", user, at: Date.now() });
    return user;
  } catch {
    // Transient network error/timeout: DO NOT logout or revoke the session.
    return null;
  }
}

export async function requestRefreshToken(): Promise<User | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const startedAt = Date.now();
  const run = async (): Promise<User | null> => {
    if (
      typeof navigator !== "undefined" &&
      navigator.locks &&
      typeof navigator.locks.request === "function"
    ) {
      return navigator.locks.request(AUTH_REFRESH_LOCK_NAME, () =>
        performRefreshRequest(startedAt),
      );
    }
    return performRefreshRequest(startedAt);
  };

  refreshPromise = run().finally(() => {
    refreshPromise = null;
  });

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

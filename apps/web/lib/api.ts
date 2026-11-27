import type { RequestAuditTrailItem, RequestRecord, User } from "@/types";

const API_BASE = "";

function extractErrorMessage(data: any, fallback: string): string {
  if (data?.error?.message) return data.error.message;
  if (typeof data?.detail === "string") return data.detail;
  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    return data.detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ");
  }
  if (data?.message) return data.message;
  return fallback;
}

function clearAuthCookies() {
  if (typeof document !== "undefined") {
    document.cookie = `access_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
    document.cookie = `refresh_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
  }
}

function getAuthHeaders(): HeadersInit {
  if (typeof window === "undefined")
    return { "Content-Type": "application/json" };
  const token = localStorage.getItem("token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// Inflight refresh promise to prevent duplicate concurrent refresh requests
let refreshPromise: Promise<string | null> | null = null;

export async function requestRefreshToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const storedRefreshToken =
        typeof window !== "undefined"
          ? localStorage.getItem("refreshToken")
          : null;

      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          refresh_token: storedRefreshToken || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error("Refresh token invalid or expired");
      }

      const data = await res.json();
      const accessToken =
        data.data?.access_token ||
        data.data?.token ||
        data.access_token ||
        data.token;
      const newRefreshToken = data.data?.refresh_token || data.refresh_token;
      const user =
        data.data?.user || (data.data?.id ? data.data : null) || data.user;

      if (accessToken) {
        if (typeof window !== "undefined") {
          localStorage.setItem("token", accessToken);
          if (newRefreshToken) {
            localStorage.setItem("refreshToken", newRefreshToken);
          }
          if (user) {
            localStorage.setItem("user", JSON.stringify(user));
          }
        }
        return accessToken as string;
      }
      return null;
    } catch {
      if (typeof window !== "undefined") {
        // refresh_token is HttpOnly, so JS cannot clear it; ask the server to
        // expire it, otherwise proxy.ts keeps bouncing /login <-> / (401 loop).
        await authService.logout();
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
const DATA_TABLE_MAX_CALLS = 50; // keep below the API limit (60 / 10s)
const DATA_TABLE_WINDOW_MS = 10_000;
const dataTableCallTimes: number[] = [];

function abortError(): Error {
  return new DOMException("The operation was aborted.", "AbortError");
}

/** Client-side limiter: delays data-table GETs instead of triggering 429s. */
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
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  await waitForDataTableSlot(url, init);
  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const headers = new Headers(init.headers || {});

  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  // If 401 Unauthorized, try refreshing token (skip if already calling auth endpoints)
  if (
    res.status === 401 &&
    !url.includes("/auth/login") &&
    !url.includes("/auth/refresh")
  ) {
    const newToken = await requestRefreshToken();
    if (newToken) {
      const retryHeaders = new Headers(init.headers || {});
      if (
        !retryHeaders.has("Content-Type") &&
        !(init.body instanceof FormData)
      ) {
        retryHeaders.set("Content-Type", "application/json");
      }
      retryHeaders.set("Authorization", `Bearer ${newToken}`);
      res = await fetch(url, {
        ...init,
        headers: retryHeaders,
        credentials: "include",
      });
    }
  }

  return res;
}

export const authService = {
  async login(username: string, password: string) {
    const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to sign in"));

    const token =
      data.data?.access_token ||
      data.data?.token ||
      data.access_token ||
      data.token;
    const refreshToken = data.data?.refresh_token || data.refresh_token;
    const user =
      data.data?.user || (data.data?.id ? data.data : null) || data.user;

    if (typeof window !== "undefined") {
      if (token) {
        localStorage.setItem("token", token);
      }
      if (refreshToken) {
        localStorage.setItem("refreshToken", refreshToken);
      }
      if (user) {
        localStorage.setItem("user", JSON.stringify(user));
      }
    }
    return { token, refresh_token: refreshToken, user, ...data };
  },

  async refreshToken(): Promise<{
    token: string;
    refresh_token?: string;
    user: User;
  }> {
    const token = await requestRefreshToken();
    if (!token) {
      throw new Error("Failed to refresh session");
    }
    const userStr =
      typeof window !== "undefined" ? localStorage.getItem("user") : null;
    const user = userStr ? JSON.parse(userStr) : null;
    const refreshToken =
      typeof window !== "undefined"
        ? localStorage.getItem("refreshToken") || undefined
        : undefined;
    return { token, refresh_token: refreshToken, user };
  },

  async me(): Promise<{ user: User }> {
    const res = await authFetch(`${API_BASE}/api/v1/auth/me`);
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Not authenticated"));
    const user =
      data.data?.user || (data.data?.id ? data.data : null) || data.user;
    return { user };
  },

  async logout() {
    try {
      const storedRefreshToken =
        typeof window !== "undefined"
          ? localStorage.getItem("refreshToken")
          : null;
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify({
          refresh_token: storedRefreshToken || undefined,
        }),
      });
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("user");
      clearAuthCookies();
    }
  },

  async changePassword(new_password: string, confirm_password: string) {
    const res = await authFetch(`${API_BASE}/api/v1/auth/change-password`, {
      method: "POST",
      body: JSON.stringify({ new_password, confirm_password }),
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to change password"));
    return data;
  },
};

export interface GetRequestsQueryOptions {
  page?: number;
  limit?: number;
  q?: string;
  status?: "all" | "pending" | "completed";
  scope?: "all" | "ad" | "email" | "internet" | "webapp" | "vpn";
  hospital?: string;
  assignee?: string;
  sortBy?: string;
  order?: "asc" | "desc";
  signal?: AbortSignal;
}

export interface EntitlementCounts {
  ad: number;
  mailbox: number;
  internet: number;
  webapp: number;
  vpn: number;
}

export interface DailyIntakeBucket {
  date_key: string;
  completed: number;
  pending: number;
  total: number;
}

export interface RequestsSummaryResponse {
  total: number;
  completed: number;
  pending: number;
  entitlement_counts?: EntitlementCounts;
  daily_intake?: DailyIntakeBucket[];
  recent_records: RequestRecord[];
}

export interface RequestHospitalFilterOption {
  code: string;
  name_th: string;
  name_en?: string | null;
  hospital_group?: string | null;
}

export interface RequestScopeFilterOption {
  code: string;
  name_th: string;
  name_en?: string | null;
  sort_order?: number;
}

export interface RequestAssigneeFilterOption {
  id: number;
  username: string;
  full_name?: string;
  role: string;
}

export interface RequestFilterOptionsResponse {
  hospitals: RequestHospitalFilterOption[];
  scopes: RequestScopeFilterOption[];
  assignees?: RequestAssigneeFilterOption[];
}

export const requestService = {
  async getData(optionsOrQ?: string | GetRequestsQueryOptions): Promise<{
    records: RequestRecord[];
    columns: string[];
    total: number;
    meta?: {
      page: number;
      limit: number;
      total: number;
      total_pages: number;
      columns: string[];
    };
  }> {
    const params = new URLSearchParams();
    let signal: AbortSignal | undefined;
    if (typeof optionsOrQ === "string") {
      if (optionsOrQ) params.set("q", optionsOrQ);
    } else if (optionsOrQ && typeof optionsOrQ === "object") {
      if (optionsOrQ.page) params.set("page", String(optionsOrQ.page));
      if (optionsOrQ.limit) params.set("limit", String(optionsOrQ.limit));
      if (optionsOrQ.q) params.set("q", optionsOrQ.q);
      if (optionsOrQ.status && optionsOrQ.status !== "all") {
        params.set("status", optionsOrQ.status);
      }
      if (optionsOrQ.scope && optionsOrQ.scope !== "all") {
        params.set("scope", optionsOrQ.scope);
      }
      if (optionsOrQ.hospital && optionsOrQ.hospital !== "all") {
        params.set("hospital", optionsOrQ.hospital);
      }
      if (optionsOrQ.assignee && optionsOrQ.assignee !== "all") {
        params.set("assignee", optionsOrQ.assignee);
      }
      if (optionsOrQ.sortBy) params.set("sort_by", optionsOrQ.sortBy);
      if (optionsOrQ.order) params.set("order", optionsOrQ.order);
      signal = optionsOrQ.signal;
    }

    const qs = params.toString();
    const url = qs
      ? `${API_BASE}/api/v1/requests?${qs}`
      : `${API_BASE}/api/v1/requests`;
    const res = await authFetch(url, { signal });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to fetch data"));

    const records = data.data || data.records || [];
    const meta = data.meta;
    const columns = meta?.columns || data.columns || [];
    const total =
      meta?.total !== undefined ? meta.total : data.total || records.length;

    return { records, columns, total, meta };
  },

  async getSummary(
    optionsOrSignal?:
      | AbortSignal
      | {
          q?: string;
          status?: "all" | "pending" | "completed";
          hospital?: string;
          assignee?: string;
          signal?: AbortSignal;
        },
  ): Promise<RequestsSummaryResponse> {
    const params = new URLSearchParams();
    let signal: AbortSignal | undefined;
    if (optionsOrSignal instanceof AbortSignal) {
      signal = optionsOrSignal;
    } else if (optionsOrSignal && typeof optionsOrSignal === "object") {
      if (optionsOrSignal.q) params.set("q", optionsOrSignal.q);
      if (optionsOrSignal.status && optionsOrSignal.status !== "all") {
        params.set("status", optionsOrSignal.status);
      }
      if (optionsOrSignal.hospital && optionsOrSignal.hospital !== "all") {
        params.set("hospital", optionsOrSignal.hospital);
      }
      if (optionsOrSignal.assignee && optionsOrSignal.assignee !== "all") {
        params.set("assignee", optionsOrSignal.assignee);
      }
      signal = optionsOrSignal.signal;
    }
    const qs = params.toString();
    const url = qs
      ? `${API_BASE}/api/v1/requests/summary?${qs}`
      : `${API_BASE}/api/v1/requests/summary`;
    const res = await authFetch(url, { signal });
    const data = await res.json();
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to fetch requests summary"),
      );
    return data.data as RequestsSummaryResponse;
  },

  async getFilterOptions(
    signal?: AbortSignal,
  ): Promise<RequestFilterOptionsResponse> {
    const res = await authFetch(`${API_BASE}/api/v1/requests/filters`, {
      signal,
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to fetch request filter options"),
      );
    return data.data as RequestFilterOptionsResponse;
  },

  async autoAssignUnassigned(): Promise<{
    assigned_requests: number;
    message: string;
  }> {
    const res = await authFetch(`${API_BASE}/api/v1/requests/auto-assign`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to auto-assign unassigned requests"),
      );
    return data.data;
  },

  async getRequest(
    ref_no: string,
    signal?: AbortSignal,
  ): Promise<{ record: RequestRecord; columns: string[] }> {
    const res = await authFetch(
      `${API_BASE}/api/v1/requests/${encodeURIComponent(ref_no)}`,
      { signal },
    );
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Request record not found"));
    const record = data.data?.record || data.record;
    const columns = data.data?.columns || data.columns || [];
    return { record, columns };
  },

  async getAuditTrails(
    ref_no: string,
    signal?: AbortSignal,
  ): Promise<RequestAuditTrailItem[]> {
    const res = await authFetch(
      `${API_BASE}/api/v1/requests/${encodeURIComponent(ref_no)}/audit-trails`,
      { signal },
    );
    const data = await res.json();
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to fetch audit trails"),
      );
    return data.data?.audit_trails || data.audit_trails || [];
  },

  async toggleStatus(ref_no: string): Promise<{
    status: string;
    message: string;
    completed_by?: number | null;
    completed_by_username?: string | null;
    completed_at?: string | null;
  }> {
    const res = await authFetch(
      `${API_BASE}/api/v1/requests/${encodeURIComponent(ref_no)}/status`,
      {
        method: "PATCH",
      },
    );
    const data = await res.json();
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to update request status"),
      );
    const statusVal = data.data?.status || data.status;
    const messageVal = data.data?.message || data.message;
    return {
      status: statusVal,
      message: messageVal,
      completed_by: data.data?.completed_by ?? null,
      completed_by_username: data.data?.completed_by_username ?? null,
      completed_at: data.data?.completed_at ?? null,
    };
  },

  async deleteRecord(ref_no: string) {
    const res = await authFetch(
      `${API_BASE}/api/v1/requests/${encodeURIComponent(ref_no)}`,
      {
        method: "DELETE",
      },
    );
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to delete request"));
    return data;
  },

  async clearAll() {
    const res = await authFetch(`${API_BASE}/api/v1/requests`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to clear database"));
    return data;
  },

  async uploadPdfs(files: File[]) {
    const formData = new FormData();
    files.forEach((f) => formData.append("pdf_files", f));

    const res = await authFetch(`${API_BASE}/api/v1/uploads`, {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to upload files"));
    return data;
  },

  getExportUrl() {
    return `${API_BASE}/api/v1/exports`;
  },
};

export const userService = {
  async listUsers(): Promise<{ users: User[] }> {
    const res = await authFetch(`${API_BASE}/api/v1/users`);
    const data = await res.json();
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to retrieve user list"),
      );
    const users = data.data || data.users || [];
    return { users };
  },

  async getUser(userId: number | string): Promise<User> {
    const res = await authFetch(
      `${API_BASE}/api/v1/users/${encodeURIComponent(String(userId))}`,
    );
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to retrieve user"));
    return data.data as User;
  },

  async createUser(payload: {
    username: string;
    password: string;
    full_name?: string;
    role: string;
    must_change_password?: boolean;
    hospital_codes?: string[];
  }) {
    const res = await authFetch(`${API_BASE}/api/v1/users`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to create user"));
    return data;
  },

  async updateUser(
    userId: number,
    payload: {
      full_name?: string;
      role: string;
      is_active: boolean;
      hospital_codes?: string[];
    },
  ) {
    const res = await authFetch(`${API_BASE}/api/v1/users/${userId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to update user"));
    return data;
  },

  async resetPassword(
    userId: number,
    payload: { new_password: string; must_change_password?: boolean },
  ) {
    const res = await authFetch(
      `${API_BASE}/api/v1/users/${userId}/reset-password`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to reset password"));
    return data;
  },

  async deleteUser(userId: number) {
    const res = await authFetch(`${API_BASE}/api/v1/users/${userId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to delete user"));
    return data;
  },
};

export interface SyncScope {
  key: string;
  name: string;
}

export interface SyncEvent {
  step: string;
  progress: number;
  message: string;
  data?: any;
  error?: string;
}

export interface SyncJob {
  id: string;
  scope: string;
  source: "manual" | "auto";
  status: "running" | "completed" | "error" | "cancelled";
  step: string;
  progress: number;
  message: string;
  logs: string[];
  log_total?: number;
  result: { saved_count?: number; skipped_existing?: number } | null;
  error: string | null;
  triggered_by?: string;
  created_at: number;
  finished_at: number | null;
}

export interface SyncHistoryItem {
  id: string;
  scope: string;
  source: string;
  status: string;
  records_count: number;
  message: string;
  triggered_by: string;
  started_at: string;
  finished_at: string | null;
  logs: string;
}

export const syncService = {
  async getScopes(): Promise<SyncScope[]> {
    const res = await authFetch(`${API_BASE}/api/v1/sync/scopes`);
    const data = await res.json();
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to fetch sync scopes"));
    return data.data || [];
  },

  /** Starts a background job; returns immediately (no long-lived connection). */
  async startJob(payload: {
    hospital: string;
    username?: string;
    password?: string;
  }): Promise<SyncJob> {
    const res = await authFetch(`${API_BASE}/api/v1/sync/jobs`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to start sync job"));
    return data.data as SyncJob;
  },

  async getJob(
    id: string,
    options?: { logOffset?: number; signal?: AbortSignal },
  ): Promise<SyncJob> {
    const qs =
      options?.logOffset !== undefined
        ? `?log_offset=${options.logOffset}`
        : "";
    const res = await authFetch(`${API_BASE}/api/v1/sync/jobs/${id}${qs}`, {
      signal: options?.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to read sync job"));
    return data.data as SyncJob;
  },

  /** Running job, else the most recent one (null if none). */
  async getCurrentJob(signal?: AbortSignal): Promise<SyncJob | null> {
    const res = await authFetch(`${API_BASE}/api/v1/sync/jobs/current`, {
      signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to read sync job"));
    return (data.data as SyncJob) || null;
  },

  /** Cancels a running sync job. */
  async cancelJob(id?: string): Promise<SyncJob> {
    const url = id
      ? `${API_BASE}/api/v1/sync/jobs/${id}/cancel`
      : `${API_BASE}/api/v1/sync/cancel`;
    const res = await authFetch(url, { method: "POST" });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to cancel sync job"));
    return data.data as SyncJob;
  },

  /** Fetches sync history records. */
  async getHistory(limit: number = 30): Promise<SyncHistoryItem[]> {
    const res = await authFetch(
      `${API_BASE}/api/v1/sync/history?limit=${limit}`,
    );
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to fetch sync history"),
      );
    return (data.data as SyncHistoryItem[]) || [];
  },

  /** Fetches a single sync history record by ID. */
  async getHistoryItem(
    id: string,
    signal?: AbortSignal,
  ): Promise<SyncHistoryItem> {
    const res = await authFetch(
      `${API_BASE}/api/v1/sync/history/${encodeURIComponent(id)}`,
      { signal },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to fetch sync history detail"),
      );
    return data.data as SyncHistoryItem;
  },

  async startSync(
    payload: { hospital: string; username?: string; password?: string },
    onEvent: (event: SyncEvent) => void,
  ): Promise<void> {
    const res = await authFetch(`${API_BASE}/api/v1/sync/paolo`, {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(
        extractErrorMessage(
          data,
          "Failed to initiate sync with Paolo Automate",
        ),
      );
    }

    if (!res.body) {
      throw new Error("ReadableStream not supported on this response");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");

      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() || "";

      for (const chunk of chunks) {
        const trimmed = chunk.trim();
        if (trimmed.startsWith("data: ")) {
          const jsonStr = trimmed.slice(6);
          try {
            const parsed = JSON.parse(jsonStr);
            onEvent(parsed);
          } catch (e) {
            console.error("Failed to parse SSE JSON payload", e, jsonStr);
          }
        }
      }
    }

    if (buffer.trim().startsWith("data: ")) {
      try {
        const parsed = JSON.parse(buffer.trim().slice(6));
        onEvent(parsed);
      } catch {
        // ignore incomplete trailing buffer
      }
    }
  },
};

export interface AuditLog {
  id: number;
  timestamp: string;
  user_id: number | null;
  username: string | null;
  role: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: string | Record<string, unknown> | null;
  status: string;
}

export interface AuditLogResponse {
  logs: AuditLog[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export const auditService = {
  async getLogs(
    params: {
      page?: number;
      limit?: number;
      action?: string;
      username?: string;
      search?: string;
      start_date?: string;
      end_date?: string;
    } = {},
    signal?: AbortSignal,
  ): Promise<AuditLogResponse> {
    const query = new URLSearchParams();
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    if (params.action) query.set("action", params.action);
    if (params.username) query.set("username", params.username);
    if (params.search) query.set("search", params.search);
    if (params.start_date) query.set("start_date", params.start_date);
    if (params.end_date) query.set("end_date", params.end_date);

    const res = await authFetch(`${API_BASE}/api/v1/logs?${query.toString()}`, {
      signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to fetch audit logs"));
    return {
      logs: data.data?.logs || [],
      meta: data.meta,
    };
  },

  async getLog(id: number | string, signal?: AbortSignal): Promise<AuditLog> {
    const res = await authFetch(
      `${API_BASE}/api/v1/logs/${encodeURIComponent(String(id))}`,
      { signal },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to fetch audit log"));
    return data.data;
  },

  async clearLogs(olderThanDays?: number): Promise<{ message: string }> {
    const url = olderThanDays
      ? `${API_BASE}/api/v1/logs?older_than_days=${olderThanDays}`
      : `${API_BASE}/api/v1/logs`;
    const res = await authFetch(url, { method: "DELETE" });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to clear audit logs"));
    return data.data;
  },
};

export interface DatabaseStats {
  requests_count: number;
  logs_count: number;
  sync_history_count: number;
  users_count: number;
  db_size_bytes: number;
  db_dsn: string;
}

export const settingsService = {
  async getDbStats(): Promise<DatabaseStats> {
    const res = await authFetch(`${API_BASE}/api/v1/settings/database/stats`);
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to fetch database statistics"),
      );
    return data.data as DatabaseStats;
  },

  async clearRequests(): Promise<{ message: string }> {
    const res = await authFetch(
      `${API_BASE}/api/v1/settings/database/clear-requests`,
      {
        method: "POST",
      },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to clear requests from database"),
      );
    return data.data;
  },

  async clearLogs(olderThanDays?: number): Promise<{ message: string }> {
    const res = await authFetch(
      `${API_BASE}/api/v1/settings/database/clear-logs`,
      {
        method: "POST",
        body: JSON.stringify({ older_than_days: olderThanDays ?? null }),
      },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to clear audit logs"));
    return data.data;
  },

  async clearSyncHistory(): Promise<{ message: string }> {
    const res = await authFetch(
      `${API_BASE}/api/v1/settings/database/clear-sync-history`,
      {
        method: "POST",
      },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(
        extractErrorMessage(data, "Failed to clear sync history"),
      );
    return data.data;
  },

  async resetDatabase(): Promise<{ message: string }> {
    const res = await authFetch(`${API_BASE}/api/v1/settings/database/reset`, {
      method: "POST",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok)
      throw new Error(extractErrorMessage(data, "Failed to reset database"));
    return data.data;
  },
};

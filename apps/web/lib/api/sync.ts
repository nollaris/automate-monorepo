import { apiClient, extractErrorMessage } from "./client";

export interface SyncScope {
  key: string;
  name: string;
}

export interface SyncEvent {
  step: string;
  progress: number;
  message: string;
  data?: Record<string, unknown>;
  error?: string;
}

export interface SyncJob {
  id: string;
  scope: string;
  source: "manual" | "auto";
  status: "queued" | "running" | "completed" | "error" | "cancelled";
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
  queue_position?: number | null;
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
    const { data, error } = await apiClient.GET("/api/v1/sync/scopes");
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "Failed to fetch sync scopes"),
      );
    }
    return (data.data || []) as SyncScope[];
  },

  async startJob(payload: {
    hospital: string;
    username?: string;
    password?: string;
  }): Promise<SyncJob> {
    const { data, error } = await apiClient.POST("/api/v1/sync/jobs", {
      body: {
        hospital: payload.hospital,
        username: payload.username ?? "",
        password: payload.password ?? "",
      },
    });
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "Failed to start sync job"));
    }
    return (data as { data: SyncJob }).data;
  },

  async getJob(
    id: string,
    options?: { logOffset?: number; signal?: AbortSignal },
  ): Promise<SyncJob> {
    const { data, error } = await apiClient.GET("/api/v1/sync/jobs/{job_id}", {
      params: {
        path: { job_id: id },
        query:
          options?.logOffset !== undefined
            ? { log_offset: options.logOffset }
            : undefined,
      },
      signal: options?.signal,
    });
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "Failed to read sync job"));
    }
    return (data as { data: SyncJob }).data;
  },

  async getCurrentJob(signal?: AbortSignal): Promise<SyncJob | null> {
    const { data, error } = await apiClient.GET("/api/v1/sync/jobs/current", {
      signal,
    });
    if (error) {
      throw new Error(extractErrorMessage(error, "Failed to read sync job"));
    }
    return (data as { data?: SyncJob | null } | undefined)?.data ?? null;
  },

  async cancelJob(id?: string): Promise<SyncJob> {
    const { data, error } = id
      ? await apiClient.DELETE("/api/v1/sync/jobs/{job_id}/cancel", {
          params: { path: { job_id: id } },
        })
      : await apiClient.DELETE("/api/v1/sync/cancel");
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "Failed to cancel sync job"));
    }
    return (data as { data: SyncJob }).data;
  },

  async getHistory(limit: number = 30): Promise<SyncHistoryItem[]> {
    const { data, error } = await apiClient.GET("/api/v1/sync/history", {
      params: { query: { limit } },
    });
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "Failed to fetch sync history"),
      );
    }
    return (data.data || []) as unknown as SyncHistoryItem[];
  },

  async getHistoryItem(
    id: string,
    signal?: AbortSignal,
  ): Promise<SyncHistoryItem> {
    const { data, error } = await apiClient.GET(
      "/api/v1/sync/history/{job_id}",
      {
        params: { path: { job_id: id } },
        signal,
      },
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to fetch sync history item"),
      );
    }
    return data.data as unknown as SyncHistoryItem;
  },
};

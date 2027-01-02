import { apiClient, extractErrorMessage } from "./client";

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
  async getJob(id: string, signal?: AbortSignal): Promise<SyncJob> {
    const { data, error } = await apiClient.GET("/api/v1/sync/jobs/{job_id}", {
      params: {
        path: { job_id: id },
      },
      signal,
    });
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "โหลดสถานะงานซิงก์ไม่สำเร็จ"));
    }
    return (data as { data: SyncJob }).data;
  },

  async getCurrentJob(signal?: AbortSignal): Promise<SyncJob | null> {
    const { data, error } = await apiClient.GET("/api/v1/sync/jobs/current", {
      signal,
    });
    if (error) {
      throw new Error(extractErrorMessage(error, "โหลดสถานะงานซิงก์ไม่สำเร็จ"));
    }
    return (data as { data?: SyncJob | null } | undefined)?.data ?? null;
  },

  async getHistory(limit: number = 30): Promise<SyncHistoryItem[]> {
    const { data, error } = await apiClient.GET("/api/v1/sync/history", {
      params: { query: { limit } },
    });
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "โหลดประวัติการซิงก์ไม่สำเร็จ"),
      );
    }
    return (data.data || []) as unknown as SyncHistoryItem[];
  },
};

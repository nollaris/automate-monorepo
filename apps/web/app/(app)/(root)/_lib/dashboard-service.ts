import { cache } from "react";
import type { AuditLog } from "@/lib/api/audit";
import type { RequestsSummaryResponse } from "@/lib/api/requests";
import { serverApiFetch } from "@/lib/api/server-client";
import type { SyncHistoryItem, SyncJob } from "@/lib/api/sync";
import type { User } from "@/types/domain";

export interface SyncQueueStatus {
  counts: Record<string, number>;
  waiting: number;
  active: number;
  worker_alive: boolean;
  max_queued: number;
  current_job: SyncJob | null;
}

export interface DashboardSyncOverview {
  queue: SyncQueueStatus | null;
  queueError: string | null;
  history: SyncHistoryItem[];
  historyError: string | null;
}

export interface DashboardLogsOverview {
  logs: AuditLog[];
  error: string | null;
}

export const getDashboardSummary = cache(async () => {
  return serverApiFetch<RequestsSummaryResponse>("/api/v1/requests/summary");
});

const fetchSyncOverview = cache(async (): Promise<DashboardSyncOverview> => {
  const [queueRes, historyRes] = await Promise.all([
    serverApiFetch<SyncQueueStatus>("/api/v1/sync/queue"),
    serverApiFetch<SyncHistoryItem[]>("/api/v1/sync/history?limit=3"),
  ]);

  return {
    queue: queueRes.data,
    queueError: queueRes.error,
    history: historyRes.data ?? [],
    historyError: historyRes.error,
  };
});

export async function getDashboardSyncOverview(
  user: User,
): Promise<DashboardSyncOverview | null> {
  if (user.role !== "admin") {
    return null;
  }
  return fetchSyncOverview();
}

const fetchRecentLogs = cache(async (): Promise<DashboardLogsOverview> => {
  const res = await serverApiFetch<{ logs: AuditLog[] }>(
    "/api/v1/logs?limit=5",
  );
  return {
    logs: res.data?.logs ?? [],
    error: res.error,
  };
});

export async function getDashboardRecentLogs(
  user: User,
): Promise<DashboardLogsOverview | null> {
  if (user.role !== "admin" && user.role !== "audit") {
    return null;
  }
  return fetchRecentLogs();
}

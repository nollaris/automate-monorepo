import { cache } from "react";
import type { AuditLog } from "@/lib/api/audit";
import type {
  RequestFilterOptionsResponse,
  RequestsSummaryResponse,
} from "@/lib/api/requests";
import { serverApiFetch } from "@/lib/api/server-client";
import type { AutoSyncSettings, DatabaseStats } from "@/lib/api/settings";
import type { SyncHistoryItem, SyncJob } from "@/lib/api/sync";
import type { User } from "@/types/domain";

export const getDashboardSummary = cache(async (hospital?: string) => {
  const query =
    hospital && hospital !== "all"
      ? `?hospital=${encodeURIComponent(hospital)}`
      : "";
  return serverApiFetch<RequestsSummaryResponse>(
    `/api/v1/requests/summary${query}`,
  );
});

export const getDashboardFilterOptions = cache(async () => {
  return serverApiFetch<RequestFilterOptionsResponse>(
    "/api/v1/requests/filters",
  );
});

export interface DashboardOperationsData {
  currentSyncJob: SyncJob | null;
  latestSyncRun: SyncHistoryItem | null;
  autoSync: AutoSyncSettings | null;
  usersList: User[];
  dbStats: DatabaseStats | null;
  recentLogs: AuditLog[];
  isLogsError: boolean;
}

export async function getDashboardOperationsData(
  user: User,
): Promise<DashboardOperationsData> {
  const isAdmin = user.role === "admin";
  const isAudit = user.role === "audit";

  if (!isAdmin && !isAudit) {
    return {
      currentSyncJob: null,
      latestSyncRun: null,
      autoSync: null,
      usersList: [],
      dbStats: null,
      recentLogs: [],
      isLogsError: false,
    };
  }

  if (isAudit) {
    const logsRes = await serverApiFetch<{ logs: AuditLog[] }>(
      "/api/v1/logs?page=1&limit=5",
    );
    return {
      currentSyncJob: null,
      latestSyncRun: null,
      autoSync: null,
      usersList: [],
      dbStats: null,
      recentLogs: logsRes.data?.logs ?? [],
      isLogsError: Boolean(logsRes.error),
    };
  }

  const [
    currentSyncRes,
    syncHistoryRes,
    autoSyncRes,
    logsRes,
    usersRes,
    dbStatsRes,
  ] = await Promise.all([
    serverApiFetch<SyncJob | null>("/api/v1/sync/jobs/current"),
    serverApiFetch<SyncHistoryItem[]>("/api/v1/sync/history?limit=1"),
    serverApiFetch<AutoSyncSettings>("/api/v1/settings/auto-sync"),
    serverApiFetch<{ logs: AuditLog[] }>("/api/v1/logs?page=1&limit=5"),
    serverApiFetch<User[]>("/api/v1/users"),
    serverApiFetch<DatabaseStats>("/api/v1/settings/database/stats"),
  ]);

  return {
    currentSyncJob: currentSyncRes.data ?? null,
    latestSyncRun: syncHistoryRes.data?.[0] ?? null,
    autoSync: autoSyncRes.data ?? null,
    usersList: usersRes.data ?? [],
    dbStats: dbStatsRes.data ?? null,
    recentLogs: logsRes.data?.logs ?? [],
    isLogsError: Boolean(logsRes.error),
  };
}

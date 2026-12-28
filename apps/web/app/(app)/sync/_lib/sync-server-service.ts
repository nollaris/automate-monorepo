import type { AutoSyncSettings } from "@/lib/api/settings";
import { serverApiFetch } from "@/lib/api/server-client";
import type { SyncHistoryItem, SyncJob } from "@/lib/api/sync";

export interface ServerSyncOverview {
  autoSync: AutoSyncSettings | null;
  currentJob: SyncJob | null;
  history: SyncHistoryItem[] | null;
}

export async function getServerSyncOverview(
  historyLimit = 30,
): Promise<ServerSyncOverview> {
  const [autoSyncRes, currentJobRes, historyRes] = await Promise.all([
    serverApiFetch<AutoSyncSettings>("/api/v1/settings/auto-sync"),
    serverApiFetch<SyncJob | null>("/api/v1/sync/jobs/current"),
    serverApiFetch<SyncHistoryItem[]>(
      `/api/v1/sync/history?limit=${historyLimit}`,
    ),
  ]);

  return {
    autoSync: autoSyncRes.data,
    currentJob: currentJobRes.data,
    history: historyRes.data,
  };
}

export async function getServerSyncHistoryItem(id: string) {
  if (!id) {
    return {
      data: null,
      error: "Invalid sync execution identifier.",
      status: 400,
    };
  }
  return serverApiFetch<SyncHistoryItem>(
    `/api/v1/sync/history/${encodeURIComponent(id)}`,
  );
}

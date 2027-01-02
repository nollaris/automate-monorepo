import type { AutoSyncSettings } from "@/lib/api/settings";
import { serverApiFetch } from "@/lib/api/server-client";
import type { SyncHistoryItem, SyncJob } from "@/lib/api/sync";

export interface ServerSyncOverview {
  autoSync: AutoSyncSettings | null;
  currentJob: SyncJob | null;
  history: SyncHistoryItem[] | null;
}

export interface ServerSyncControls {
  autoSync: AutoSyncSettings | null;
  currentJob: SyncJob | null;
}

export async function getServerSyncControls(): Promise<ServerSyncControls> {
  const [autoSyncRes, currentJobRes] = await Promise.all([
    serverApiFetch<AutoSyncSettings>("/api/v1/settings/auto-sync"),
    serverApiFetch<SyncJob | null>("/api/v1/sync/jobs/current"),
  ]);

  return {
    autoSync: autoSyncRes.data,
    currentJob: currentJobRes.data,
  };
}

export async function getServerSyncHistory(
  historyLimit = 30,
): Promise<SyncHistoryItem[] | null> {
  const historyRes = await serverApiFetch<SyncHistoryItem[]>(
    `/api/v1/sync/history?limit=${historyLimit}`,
  );
  return historyRes.data;
}

export async function getServerSyncOverview(
  historyLimit = 30,
): Promise<ServerSyncOverview> {
  const [controls, history] = await Promise.all([
    getServerSyncControls(),
    getServerSyncHistory(historyLimit),
  ]);

  return {
    autoSync: controls.autoSync,
    currentJob: controls.currentJob,
    history,
  };
}

export async function getServerSyncHistoryItem(id: string) {
  if (!id) {
    return {
      data: null,
      error: "รหัสการซิงก์ไม่ถูกต้อง",
      status: 400,
    };
  }
  return serverApiFetch<SyncHistoryItem>(
    `/api/v1/sync/history/${encodeURIComponent(id)}`,
  );
}

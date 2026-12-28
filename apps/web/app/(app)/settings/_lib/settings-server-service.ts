import type { DatabaseStats, LogRetentionSettings } from "@/lib/api/settings";
import { serverApiFetch } from "@/lib/api/server-client";

export interface ServerSettingsOverview {
  stats: DatabaseStats | null;
  retention: LogRetentionSettings | null;
}

export async function getServerSettingsOverview(): Promise<ServerSettingsOverview> {
  const [statsRes, retentionRes] = await Promise.all([
    serverApiFetch<DatabaseStats>("/api/v1/settings/database/stats"),
    serverApiFetch<LogRetentionSettings>("/api/v1/settings/log-retention"),
  ]);

  return {
    stats: statsRes.data,
    retention: retentionRes.data,
  };
}


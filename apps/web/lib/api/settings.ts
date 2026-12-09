import type { SyncJob } from "./sync";
import { apiClient, extractErrorMessage } from "./client";

export interface DatabaseStats {
  requests_count: number;
  logs_count: number;
  sync_history_count: number;
  users_count: number;
  sessions_count: number;
  db_size_bytes: number;
  db_dsn: string;
}

export interface RetentionFieldRange {
  min: number;
  max: number;
}

export interface LogRetentionLimits {
  clear_interval_hours: RetentionFieldRange;
  audit_retention_days: RetentionFieldRange;
  audit_max_records: RetentionFieldRange;
  sync_retention_days: RetentionFieldRange;
  sync_max_records: RetentionFieldRange;
  session_retention_days: RetentionFieldRange;
}

export interface LogCleanupSummary {
  audit_deleted: number;
  sync_deleted: number;
  sessions_deleted: number;
  refresh_tokens_deleted: number;
  total_deleted: number;
}

export interface LogCleanupResult extends LogCleanupSummary {
  cleared_at?: string | null;
}

export interface LogRetentionSettings {
  auto_clear_enabled: boolean;
  clear_interval_hours: number;
  audit_retention_days: number;
  audit_max_records: number;
  sync_retention_days: number;
  sync_max_records: number;
  session_retention_days: number;
  last_cleared_at?: string | null;
  last_clear_summary?: LogCleanupSummary | null;
  updated_at?: string | null;
  limits: LogRetentionLimits;
}

export interface LogRetentionUpdatePayload {
  auto_clear_enabled: boolean;
  clear_interval_hours: number;
  audit_retention_days: number;
  audit_max_records: number;
  sync_retention_days: number;
  sync_max_records: number;
  session_retention_days: number;
}

export interface AutoSyncSettings {
  enabled: boolean;
  scope: "all" | "paolo" | "phyathai";
  interval_minutes: number;
  portal_username: string;
  has_password: boolean;
  last_run_at?: string | null;
  updated_at?: string | null;
}

export interface AutoSyncSettingsUpdatePayload {
  enabled: boolean;
  scope: "all" | "paolo" | "phyathai";
  interval_minutes: number;
  portal_username: string;
  portal_password?: string | null;
  clear_credentials?: boolean;
}

export const settingsService = {
  async getDbStats(): Promise<DatabaseStats> {
    const { data, error } = await apiClient.GET(
      "/api/v1/settings/database/stats",
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to fetch database statistics"),
      );
    }
    return data.data as DatabaseStats;
  },

  async clearRequests(): Promise<{ message: string }> {
    const { data, error } = await apiClient.POST(
      "/api/v1/settings/database/clear-requests",
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to clear requests from database"),
      );
    }
    return data.data;
  },

  async clearLogs(olderThanDays?: number): Promise<{ message: string }> {
    const { data, error } = await apiClient.POST(
      "/api/v1/settings/database/clear-logs",
      {
        body: { older_than_days: olderThanDays ?? null },
      },
    );
    if (error || !data?.data) {
      throw new Error(extractErrorMessage(error, "Failed to clear audit logs"));
    }
    return data.data;
  },

  async clearSyncHistory(): Promise<{ message: string }> {
    const { data, error } = await apiClient.POST(
      "/api/v1/settings/database/clear-sync-history",
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to clear sync history"),
      );
    }
    return data.data;
  },

  async resetDatabase(): Promise<{ message: string }> {
    const { data, error } = await apiClient.POST(
      "/api/v1/settings/database/reset",
    );
    if (error || !data?.data) {
      throw new Error(extractErrorMessage(error, "Failed to reset database"));
    }
    return data.data;
  },

  async getAutoSyncSettings(): Promise<AutoSyncSettings> {
    const { data, error } = await apiClient.GET("/api/v1/settings/auto-sync");
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to fetch auto-sync settings"),
      );
    }
    return data.data as AutoSyncSettings;
  },

  async updateAutoSyncSettings(
    payload: AutoSyncSettingsUpdatePayload,
  ): Promise<AutoSyncSettings> {
    const { data, error } = await apiClient.PUT("/api/v1/settings/auto-sync", {
      body: {
        enabled: payload.enabled,
        scope: payload.scope,
        interval_minutes: payload.interval_minutes,
        portal_username: payload.portal_username,
        portal_password: payload.portal_password ?? null,
        clear_credentials: payload.clear_credentials ?? false,
      },
    });
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to update auto-sync settings"),
      );
    }
    return data.data as AutoSyncSettings;
  },

  async triggerAutoSync(): Promise<SyncJob> {
    const { data, error } = await apiClient.POST(
      "/api/v1/settings/auto-sync/trigger",
    );
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "Failed to trigger synchronization"),
      );
    }
    return (data as { data: SyncJob }).data;
  },

  async getLogRetentionSettings(): Promise<LogRetentionSettings> {
    const { data, error } = await apiClient.GET(
      "/api/v1/settings/log-retention",
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to fetch log retention settings"),
      );
    }
    return data.data as LogRetentionSettings;
  },

  async updateLogRetentionSettings(
    payload: LogRetentionUpdatePayload,
  ): Promise<LogRetentionSettings> {
    const { data, error } = await apiClient.PUT(
      "/api/v1/settings/log-retention",
      {
        body: payload,
      },
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to update log retention settings"),
      );
    }
    return data.data as LogRetentionSettings;
  },

  async runLogRetentionCleanup(): Promise<LogCleanupResult> {
    const { data, error } = await apiClient.POST(
      "/api/v1/settings/log-retention/run",
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to run log retention cleanup"),
      );
    }
    return data.data as LogCleanupResult;
  },
};

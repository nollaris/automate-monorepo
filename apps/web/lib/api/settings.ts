import { apiClient, extractErrorMessage } from "./client";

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
      throw new Error(
        extractErrorMessage(error, "Failed to clear audit logs"),
      );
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
};

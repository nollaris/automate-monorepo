import { ApiHttpError, apiClient, extractErrorMessage } from "./client";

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
    const { data, error, response } = await apiClient.GET("/api/v1/logs", {
      params: {
        query: {
          page: params.page,
          limit: params.limit,
          action: params.action,
          username: params.username,
          search: params.search,
          start_date: params.start_date,
          end_date: params.end_date,
        },
      },
      signal,
    });
    if (error || !data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "โหลดบันทึกการใช้งานไม่สำเร็จ"),
        response.status,
      );
    }
    return {
      logs: (data.data?.logs || []) as unknown as AuditLog[],
      meta: data.meta as AuditLogResponse["meta"],
    };
  },
};

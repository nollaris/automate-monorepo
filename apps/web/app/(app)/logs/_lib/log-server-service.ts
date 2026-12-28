import type { AuditLog, AuditLogResponse } from "@/lib/api/audit";
import {
  buildServerQueryString,
  serverApiFetch,
  serverApiFetchEnvelope,
} from "@/lib/api/server-client";

export interface ServerAuditLogsParams {
  page: number;
  limit: number;
  search?: string;
  action?: string;
}

export async function getServerAuditLogs(
  params: ServerAuditLogsParams,
): Promise<{ data: AuditLogResponse | null; error: string | null }> {
  const qs = buildServerQueryString({
    page: params.page,
    limit: params.limit,
    search: params.search,
    action: params.action,
  });
  const result = await serverApiFetchEnvelope<
    { logs?: AuditLog[] },
    AuditLogResponse["meta"]
  >(`/api/v1/logs${qs}`);

  if (result.error || !result.data) {
    return { data: null, error: result.error };
  }

  return {
    data: {
      logs: result.data.logs ?? [],
      meta: result.meta ?? undefined,
    },
    error: null,
  };
}

export async function getServerAuditLog(id: string) {
  const numericId = Number(id);
  if (!id || Number.isNaN(numericId)) {
    return {
      data: null,
      error: "Invalid audit log identifier.",
      status: 400,
    };
  }
  return serverApiFetch<AuditLog>(`/api/v1/logs/${numericId}`);
}

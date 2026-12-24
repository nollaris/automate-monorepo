import type { AuditLog } from "@/lib/api/audit";
import { serverApiFetch } from "@/lib/api/server-client";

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

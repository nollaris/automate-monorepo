import { serverApiFetch } from "@/lib/api/server-client";
import type { SyncHistoryItem } from "@/lib/api/sync";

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

import { cache } from "react";
import type { RequestsSummaryResponse } from "@/lib/api/requests";
import { serverApiFetch } from "@/lib/api/server-client";
import type { SyncHistoryItem } from "@/lib/api/sync";
import type { User } from "@/types/domain";

export const getDashboardSummary = cache(async () => {
  return serverApiFetch<RequestsSummaryResponse>("/api/v1/requests/summary");
});

export async function getDashboardLatestSync(
  user: User,
): Promise<SyncHistoryItem | null> {
  if (user.role !== "admin") {
    return null;
  }

  const syncHistoryRes = await serverApiFetch<SyncHistoryItem[]>(
    "/api/v1/sync/history?limit=1",
  );
  return syncHistoryRes.data?.[0] ?? null;
}

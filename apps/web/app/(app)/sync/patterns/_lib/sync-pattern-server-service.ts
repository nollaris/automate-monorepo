import { serverApiFetch } from "@/lib/api/server-client";
import type { SyncPatternItem } from "@/lib/api/sync-patterns";

export async function getServerSyncPatterns(): Promise<{
  patterns: SyncPatternItem[] | null;
  error: string | null;
}> {
  const result = await serverApiFetch<SyncPatternItem[]>(
    "/api/v1/sync-patterns",
  );
  return {
    patterns: result.data,
    error: result.error,
  };
}

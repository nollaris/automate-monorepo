"use client";

import { useQuery } from "@tanstack/react-query";
import { syncPatternService } from "@/lib/api/sync-patterns";
import { syncPatternKeys } from "@/lib/query-keys";

/**
 * Fetches the DB-backed hospital & Ref No prefix catalog used by AD/Email script
 * generation and email domain derivation.
 */
export function useAdScriptCatalog() {
  return useQuery({
    queryKey: syncPatternKeys.adscriptCatalog(),
    queryFn: () => syncPatternService.getAdScriptCatalog(),
    staleTime: 60_000,
  });
}

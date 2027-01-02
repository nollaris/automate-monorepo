"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { syncService, type SyncHistoryItem } from "@/lib/api/sync";
import { syncKeys } from "@/lib/query-keys";
import { useSyncControls } from "./sync-controls-context";
import { SyncHistoryTable } from "./sync-history-table";

interface SyncHistorySectionProps {
  initialHistory?: SyncHistoryItem[];
}

export function SyncHistorySection({
  initialHistory,
}: SyncHistorySectionProps = {}) {
  const { user } = useAuth();
  const canSync = user?.role === "admin";
  const { hasCredentials, openSettings } = useSyncControls();

  const historyQuery = useQuery({
    queryKey: syncKeys.history(30),
    queryFn: () => syncService.getHistory(30),
    initialData: initialHistory,
    enabled: canSync,
  });

  return (
    <SyncHistoryTable
      items={historyQuery.data ?? []}
      isLoading={historyQuery.isLoading}
      isFetching={historyQuery.isFetching}
      hasCredentials={hasCredentials}
      onOpenSettings={openSettings}
      errorMessage={
        historyQuery.isError
          ? historyQuery.error instanceof Error
            ? historyQuery.error.message
            : "ไม่สามารถโหลดประวัติการซิงก์ข้อมูลได้"
          : undefined
      }
      onRefresh={() => historyQuery.refetch()}
    />
  );
}

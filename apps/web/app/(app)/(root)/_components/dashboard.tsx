"use client";

import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import type { KpiStats } from "@/types";
import { KpiCards } from "./kpi-cards";
import { RecentRequestsTable } from "./recent-requests-table";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/skeleton";

export function Dashboard() {
  const {
    data,
    isLoading: loading,
    isFetching,
    isError,
    error,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    queryKey: requestKeys.summary(),
    queryFn: ({ signal }) => requestService.getSummary(signal),
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
  });

  const stats: KpiStats = useMemo(
    () => ({
      total: data?.total ?? 0,
      completed: data?.completed ?? 0,
      pending: data?.pending ?? 0,
    }),
    [data],
  );

  const recentRecords = useMemo(
    () => data?.recent_records ?? [],
    [data],
  );

  return (
    <div className="space-y-4 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-base sm:text-lg font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
            Dashboard Overview
          </h1>
          <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
            Directory and mailbox provisioning queue status
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          {dataUpdatedAt > 0 && (
            <span className="text-[11px] text-[#667085] dark:text-[#94a3b8]">
              Updated {new Date(dataUpdatedAt).toLocaleTimeString("en-GB")}
            </span>
          )}
          <Button
            variant="outline"
            size="xs"
            onClick={() => refetch()}
            disabled={isFetching}
            title="Refresh dashboard"
          >
            <RefreshCw
              className={`w-3 h-3 ${isFetching ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Alert Notification */}
      {isError && (
        <Alert
          type="error"
          message={
            error instanceof Error
              ? error.message
              : "Failed to fetch queue data."
          }
        />
      )}

      {/* Quiet Metric Summary Strip */}
      {loading ? (
        <div
          aria-busy="true"
          aria-label="Loading dashboard metrics"
          className="space-y-4"
        >
          <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] px-4 py-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-7 w-14" />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <div className="divide-y divide-[#e2e2dc]/70 dark:divide-[#283244]/70">
              {[0, 1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="px-4 py-3 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Skeleton className="h-4 w-28 shrink-0" />
                    <Skeleton className="h-4 w-44" />
                  </div>
                  <Skeleton className="h-4 w-20 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <KpiCards stats={stats} />

          {/* Priority Provisioning Queue */}
          <RecentRequestsTable records={recentRecords} />
        </>
      )}
    </div>
  );
}

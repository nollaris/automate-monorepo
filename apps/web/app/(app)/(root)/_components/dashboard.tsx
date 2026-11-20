"use client";

import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import type { KpiStats } from "@/types";
import { KpiCards } from "./kpi-cards";
import { RecentRequestsTable } from "./recent-requests-table";
import { StatusAlert } from "@/components/status-alert";
import { Skeleton } from "@repo/ui/components/skeleton";

export function Dashboard() {
  const {
    data,
    isLoading: loading,
    isError,
    error,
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
          <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            Dashboard Overview
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Directory and mailbox provisioning queue status
          </p>
        </div>
      </div>

      {/* Alert Notification */}
      {isError && (
        <StatusAlert
          tone="error"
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
          <div className="bg-card rounded-md border border-border px-4 py-2.5 flex flex-wrap items-center gap-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-28" />
          </div>

          <div className="bg-card rounded-md border border-border overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <div className="divide-y divide-border/70">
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

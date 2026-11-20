"use client";

import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { auditService, requestService } from "@/lib/api";
import { logKeys, requestKeys } from "@/lib/query-keys";
import type { KpiStats } from "@/types";
import { KpiCards } from "./kpi-cards";
import { ProvisioningChart } from "./provisioning-chart";
import { RecentLogsCard } from "./recent-logs-card";
import { RecentRequestsTable } from "./recent-requests-table";
import { StatusAlert } from "@/components/status-alert";
import { Skeleton } from "@repo/ui/components/skeleton";

export function Dashboard() {
  const { user } = useAuth();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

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

  const logsQuery = useQuery({
    queryKey: logKeys.list({ page: 1, limit: 8 }),
    queryFn: ({ signal }) => auditService.getLogs({ page: 1, limit: 8 }, signal),
    enabled: canViewLogs,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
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
    <div className="space-y-4 w-full min-w-0">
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

      {/* Quiet Metric Summary Strip + Charts + Logs + Queue */}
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-card rounded-md border border-border p-4 space-y-3">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-2.5 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
            {canViewLogs && (
              <div className="lg:col-span-5 bg-card rounded-md border border-border p-4 space-y-3">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            )}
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className={canViewLogs ? "lg:col-span-7" : "lg:col-span-12"}>
              <ProvisioningChart stats={stats} records={recentRecords} />
            </div>

            {canViewLogs && (
              <div className="lg:col-span-5">
                <RecentLogsCard
                  logs={logsQuery.data?.logs ?? []}
                  isLoading={logsQuery.isLoading}
                  isError={logsQuery.isError}
                  errorMessage={
                    logsQuery.error instanceof Error
                      ? logsQuery.error.message
                      : undefined
                  }
                />
              </div>
            )}
          </div>

          {/* Priority Provisioning Queue */}
          <RecentRequestsTable records={recentRecords} />
        </>
      )}
    </div>
  );
}

"use client";

import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import type { KpiStats } from "@/types";
import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import { StatusAlert } from "@/components/status-alert";
import { KpiCards } from "./kpi-cards";
import { ProvisioningChart } from "./provisioning-chart";
import { RecentRequestsTable } from "./recent-requests-table";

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
    <div className="w-full min-w-0 space-y-4">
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

      {loading ? (
        <div
          aria-busy="true"
          aria-label="Loading dashboard metrics"
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <Card key={idx} size="sm">
                <CardHeader>
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-7 w-16" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-3.5 w-32" />
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader className="border-b">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3.5 w-64" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-2.5 w-full" />
              <Skeleton className="h-36 w-full" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b">
              <Skeleton className="h-4 w-40" />
            </CardHeader>
            <CardContent className="space-y-3">
              {[0, 1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-4 py-1"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Skeleton className="h-4 w-28 shrink-0" />
                    <Skeleton className="h-4 w-44" />
                  </div>
                  <Skeleton className="h-4 w-20 shrink-0" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : (
        <>
          <KpiCards stats={stats} />
          <ProvisioningChart
            stats={stats}
            records={recentRecords}
            entitlementCounts={data?.entitlement_counts}
            dailyIntake={data?.daily_intake}
          />
          <RecentRequestsTable records={recentRecords} />
        </>
      )}
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/app/_lib/auth-context";
import {
  auditService,
  requestService,
  settingsService,
  syncService,
  userService,
} from "@/lib/api";
import {
  logKeys,
  requestKeys,
  settingsKeys,
  syncKeys,
  userKeys,
} from "@/lib/query-keys";
import type { KpiStats } from "@/types";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Skeleton } from "@repo/ui/components/skeleton";
import { StatusToast } from "@/components/status-toast";
import { RefreshCw, Layers } from "lucide-react";
import { EntitlementMatrix } from "./entitlement-matrix";
import { IntakeVelocityChart } from "./intake-velocity-chart";
import { OperationsRail } from "./operations-rail";
import { QueueHero } from "./queue-hero";
import { RecentRequestsTable } from "./recent-requests-table";

export function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [hospitalFilter, setHospitalFilter] = useState("all");

  const role = user?.role ?? "operator";
  const isAdmin = role === "admin";
  const isAudit = role === "audit";

  const summaryParams = useMemo(
    () => (hospitalFilter !== "all" ? { hospital: hospitalFilter } : undefined),
    [hospitalFilter],
  );

  const summaryQuery = useQuery({
    queryKey: requestKeys.summary(summaryParams),
    queryFn: ({ signal }) =>
      requestService.getSummary({
        hospital: hospitalFilter !== "all" ? hospitalFilter : undefined,
        signal,
      }),
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
  });

  const filtersQuery = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: ({ signal }) => requestService.getFilterOptions(signal),
    staleTime: 5 * 60_000,
  });

  const currentSyncQuery = useQuery({
    queryKey: syncKeys.current(),
    queryFn: ({ signal }) => syncService.getCurrentJob(signal),
    enabled: isAdmin,
    staleTime: 15_000,
    refetchInterval: (q) =>
      q.state.data?.status === "running" || q.state.data?.status === "queued"
        ? 4_000
        : 45_000,
    refetchIntervalInBackground: false,
  });

  const syncHistoryQuery = useQuery({
    queryKey: syncKeys.history(1),
    queryFn: () => syncService.getHistory(1),
    enabled: isAdmin,
    staleTime: 30_000,
  });

  const autoSyncQuery = useQuery({
    queryKey: settingsKeys.autoSync(),
    queryFn: () => settingsService.getAutoSyncSettings(),
    enabled: isAdmin,
    staleTime: 60_000,
  });

  const logsQuery = useQuery({
    queryKey: logKeys.list({ page: 1, limit: 5 }),
    queryFn: ({ signal }) =>
      auditService.getLogs({ page: 1, limit: 5 }, signal),
    enabled: isAdmin || isAudit,
    staleTime: 20_000,
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
  });

  const usersQuery = useQuery({
    queryKey: userKeys.list(),
    queryFn: () => userService.listUsers(),
    enabled: isAdmin,
    staleTime: 60_000,
  });

  const dbStatsQuery = useQuery({
    queryKey: settingsKeys.dbStats(),
    queryFn: () => settingsService.getDbStats(),
    enabled: isAdmin,
    staleTime: 60_000,
  });

  const data = summaryQuery.data;
  const stats: KpiStats = useMemo(
    () => ({
      total: data?.total ?? 0,
      completed: data?.completed ?? 0,
      pending: data?.pending ?? 0,
    }),
    [data],
  );

  const recentRecords = useMemo(() => data?.recent_records ?? [], [data]);
  const hospitalOptions = useMemo(
    () => filtersQuery.data?.hospitals ?? [],
    [filtersQuery.data],
  );
  const selectedHospitalLabel = useMemo(() => {
    if (hospitalFilter === "all") return undefined;
    const match = hospitalOptions.find((h) => h.code === hospitalFilter);
    return match ? `${match.code} — ${match.name_th}` : hospitalFilter;
  }, [hospitalFilter, hospitalOptions]);

  const handleRefresh = () => {
    queryClient.invalidateQueries({
      queryKey: requestKeys.summary(summaryParams),
    });
    if (isAdmin) {
      queryClient.invalidateQueries({ queryKey: syncKeys.current() });
      queryClient.invalidateQueries({ queryKey: syncKeys.history(1) });
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
    }
    if (isAdmin || isAudit) {
      queryClient.invalidateQueries({
        queryKey: logKeys.list({ page: 1, limit: 5 }),
      });
    }
  };

  const isRefreshing = summaryQuery.isFetching && !summaryQuery.isLoading;

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Command Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            Provisioning command desk
          </h1>
          <p className="text-xs text-muted-foreground">
            Hospital IT account intake, entitlement demand, and queue readiness
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hospitalOptions.length > 0 && (
            <Select
              value={hospitalFilter}
              onValueChange={(val) => {
                if (val) setHospitalFilter(val);
              }}
            >
              <SelectTrigger
                aria-label="Filter dashboard by hospital"
                className="h-8 w-52 text-xs"
              >
                <SelectValue>
                  {hospitalFilter === "all"
                    ? "All hospitals"
                    : hospitalOptions.find((h) => h.code === hospitalFilter)
                        ?.name_th || hospitalFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All hospitals</SelectItem>
                {hospitalOptions.map((h) => (
                  <SelectItem key={h.code} value={h.code}>
                    {h.code} — {h.name_th}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw
              data-icon="inline-start"
              className={cn(isRefreshing && "animate-spin")}
            />
            <span>Refresh</span>
          </Button>

          <Button
            variant="default"
            size="sm"
            nativeButton={false}
            render={<Link href="/requests" />}
          >
            <Layers data-icon="inline-start" />
            <span>Requests queue</span>
          </Button>
        </div>
      </div>

      {summaryQuery.isError && (
        <StatusToast
          tone="error"
          message={
            summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : "Failed to fetch dashboard summary."
          }
        />
      )}

      {summaryQuery.isLoading ? (
        <div
          aria-busy="true"
          aria-label="Loading dashboard telemetry"
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 space-y-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-24" />
              <Skeleton className="h-2.5 w-full rounded-full" />
              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-border">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </div>
            <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-4">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-48 w-full" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 space-y-3">
              <Skeleton className="h-4 w-36" />
              {[0, 1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} className="h-8 w-full" />
              ))}
            </div>
            <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-3">
              <Skeleton className="h-4 w-40" />
              {[0, 1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="h-9 w-full" />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Hero Telemetry Band */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <QueueHero stats={stats} hospitalLabel={selectedHospitalLabel} />
            </div>
            <div className="lg:col-span-7">
              <IntakeVelocityChart
                dailyIntake={data?.daily_intake}
                records={recentRecords}
              />
            </div>
          </div>

          {/* Analytical & Role-Aware Operations Band */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <EntitlementMatrix
                total={stats.total}
                entitlementCounts={data?.entitlement_counts}
                records={recentRecords}
              />
            </div>
            <div className="lg:col-span-7">
              {user && (
                <OperationsRail
                  role={role}
                  user={user}
                  currentSyncJob={currentSyncQuery.data}
                  latestSyncRun={syncHistoryQuery.data?.[0] ?? null}
                  autoSync={autoSyncQuery.data}
                  isSyncLoading={
                    isAdmin &&
                    (currentSyncQuery.isLoading || syncHistoryQuery.isLoading)
                  }
                  usersList={usersQuery.data?.users}
                  dbStats={dbStatsQuery.data}
                  recentLogs={logsQuery.data?.logs}
                  isLogsLoading={logsQuery.isLoading}
                  isLogsError={logsQuery.isError}
                />
              )}
            </div>
          </div>

          {/* Priority Action Queue */}
          <RecentRequestsTable
            records={recentRecords}
            pendingCount={stats.pending}
          />
        </>
      )}
    </div>
  );
}

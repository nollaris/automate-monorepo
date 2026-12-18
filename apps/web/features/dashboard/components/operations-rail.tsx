import React from "react";
import Link from "next/link";
import type { AuditLog } from "@/lib/api/audit";
import type { AutoSyncSettings, DatabaseStats } from "@/lib/api/settings";
import type { SyncHistoryItem, SyncJob } from "@/lib/api/sync";
import type { User } from "@/types/domain";
import { formatThaiDateTime } from "@/lib/date";
import { cn } from "@repo/ui/lib/utils";
import { badgeVariants } from "@repo/ui/components/badge";
import { buttonVariants } from "@repo/ui/components/button";
import { Progress } from "@repo/ui/components/progress";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  ArrowUpRight,
  Building2,
  Database,
  History,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";

interface OperationsRailProps {
  role: User["role"];
  user: User;
  // Admin-only sync & system telemetry
  currentSyncJob?: SyncJob | null;
  latestSyncRun?: SyncHistoryItem | null;
  autoSync?: AutoSyncSettings | null;
  isSyncLoading?: boolean;
  usersList?: User[];
  dbStats?: DatabaseStats | null;
  // Admin + Audit logs
  recentLogs?: AuditLog[];
  isLogsLoading?: boolean;
  isLogsError?: boolean;
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value.toFixed(unitIdx === 0 ? 0 : 1)} ${units[unitIdx]}`;
}

export function OperationsRail({
  role,
  user,
  currentSyncJob,
  latestSyncRun,
  autoSync,
  isSyncLoading = false,
  usersList = [],
  dbStats,
  recentLogs = [],
  isLogsLoading = false,
  isLogsError = false,
}: OperationsRailProps) {
  const isAdmin = role === "admin";
  const isAudit = role === "audit";

  // Operator view: Hospital coverage & quick workspace links
  if (!isAdmin && !isAudit) {
    const assignedHospitals = user.hospitals ?? [];
    return (
      <section
        aria-label="Operator coverage and shortcuts"
        className="flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Assigned hospital coverage
              </h2>
              <p className="text-xs text-muted-foreground">
                Requests routed to your operator desk
              </p>
            </div>
            <Building2 className="size-4 shrink-0 text-muted-foreground" />
          </div>

          {assignedHospitals.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {assignedHospitals.map((h) => (
                <span
                  key={h.code}
                  data-slot="badge"
                  className={cn(badgeVariants({ variant: "outline" }), "py-1")}
                >
                  <span className="font-mono font-medium">{h.code}</span>
                  {h.name_th && (
                    <span className="ml-1 text-muted-foreground">
                      {h.name_th}
                    </span>
                  )}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              All unassigned or directly assigned requests in your queue appear
              here.
            </p>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <span className="text-xs text-muted-foreground">
            Signed in as{" "}
            <span className="font-mono font-medium text-foreground">
              {user.username}
            </span>
          </span>
          <div className="flex items-center gap-2">
            <Link
              href="/settings"
              className={buttonVariants({ variant: "outline", size: "xs" })}
            >
              <span>Account settings</span>
            </Link>
            <Link
              href="/requests"
              className={buttonVariants({ variant: "secondary", size: "xs" })}
            >
              <span>Go to queue</span>
              <ArrowUpRight data-icon="inline-end" />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const isJobActive =
    currentSyncJob?.status === "running" || currentSyncJob?.status === "queued";

  const activeUsersCount = usersList.filter(
    (u) => u.is_active !== false,
  ).length;
  const resetPendingCount = usersList.filter(
    (u) => u.must_change_password,
  ).length;

  return (
    <section
      aria-label="System operations and audit stream"
      className="flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5"
    >
      <div className="space-y-4">
        {/* Admin-only Portal Sync Pulse */}
        {isAdmin && (
          <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RefreshCw
                  className={cn(
                    "size-3.5 text-primary",
                    isJobActive && "animate-spin",
                  )}
                />
                <span className="text-xs font-semibold text-foreground">
                  Portal sync
                </span>
                {autoSync && (
                  <span
                    data-slot="badge"
                    className={cn(
                      badgeVariants({ variant: "secondary" }),
                      "font-mono text-[11px]",
                    )}
                  >
                    {autoSync.enabled
                      ? `Auto ${autoSync.interval_minutes}m`
                      : "Manual"}
                  </span>
                )}
              </div>
              <Link
                href="/sync"
                className={buttonVariants({ variant: "ghost", size: "xs" })}
              >
                <span>Manage</span>
                <ArrowUpRight data-icon="inline-end" />
              </Link>
            </div>

            {isSyncLoading ? (
              <Skeleton className="h-5 w-full" />
            ) : isJobActive && currentSyncJob ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate text-foreground">
                    {currentSyncJob.message || currentSyncJob.step}
                  </span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {currentSyncJob.progress}%
                  </span>
                </div>
                <Progress
                  value={currentSyncJob.progress}
                  aria-label="Portal sync progress"
                />
              </div>
            ) : latestSyncRun ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    data-slot="badge"
                    className={badgeVariants({
                      variant:
                        latestSyncRun.status === "completed"
                          ? "secondary"
                          : "destructive",
                    })}
                  >
                    {latestSyncRun.status}
                  </span>
                  <span className="truncate text-muted-foreground">
                    {latestSyncRun.records_count} records ({latestSyncRun.scope}
                    )
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {formatThaiDateTime(latestSyncRun.started_at)}
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No portal sync runs recorded yet.
              </p>
            )}
          </div>
        )}

        {/* Recent Audit Stream (Admin & Audit) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="size-3.5 text-muted-foreground" />
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Recent audit stream
              </h2>
            </div>
            <Link
              href="/logs"
              className={buttonVariants({ variant: "ghost", size: "xs" })}
            >
              <span>All logs</span>
              <ArrowUpRight data-icon="inline-end" />
            </Link>
          </div>

          {isLogsError ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              Unable to load recent audit events.
            </p>
          ) : isLogsLoading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 py-1"
                >
                  <Skeleton className="h-3.5 w-44" />
                  <Skeleton className="h-3.5 w-20" />
                </div>
              ))}
            </div>
          ) : recentLogs.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No audit events recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentLogs.map((log) => {
                const isOk = log.status === "success";
                return (
                  <li key={log.id}>
                    <Link
                      href={`/logs/${log.id}`}
                      className="flex items-center justify-between gap-3 py-2 text-xs transition-colors hover:bg-muted/40 rounded px-1.5 -mx-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            isOk ? "bg-emerald-500" : "bg-destructive",
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate font-mono font-medium text-foreground">
                          {log.action}
                        </span>
                        <span className="hidden truncate text-muted-foreground sm:inline">
                          {log.username || "system"}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                        {formatThaiDateTime(log.timestamp)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Admin-only Directory & Storage Footprint */}
      {isAdmin && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
          <Link
            href="/users"
            className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            <Users className="size-3.5" />
            <span className="font-mono tabular-nums">
              {activeUsersCount}/{usersList.length}
            </span>
            <span>active users</span>
            {resetPendingCount > 0 && (
              <span className="text-amber-600 dark:text-amber-400">
                ({resetPendingCount} reset pending)
              </span>
            )}
          </Link>

          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            <Database className="size-3.5" />
            <span className="font-mono tabular-nums">
              {dbStats ? formatBytes(dbStats.db_size_bytes) : "-"}
            </span>
            <span>DB</span>
          </Link>
        </div>
      )}

      {isAudit && (
        <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-primary" />
            <span>Read-only compliance view</span>
          </span>
          <Link
            href="/history"
            className="font-medium text-foreground hover:underline"
          >
            Browse completed history
          </Link>
        </div>
      )}
    </section>
  );
}

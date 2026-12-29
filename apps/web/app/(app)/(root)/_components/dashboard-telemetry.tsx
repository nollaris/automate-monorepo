import React from "react";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { AlertTriangle } from "lucide-react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { formatThaiDateTime } from "@/lib/date";
import type { KpiStats } from "@/types/domain";
import { getDashboardSummary } from "../_lib/dashboard-service";
import { DailyIntakeChart } from "./daily-intake-chart";
import { DashboardRetryButton } from "./dashboard-retry-button";
import { EntitlementMatrix } from "./entitlement-matrix";
import { RecentRequestsTable } from "./recent-requests-table";

interface DashboardTelemetryProps {
  syncSlot?: React.ReactNode;
  logsSlot?: React.ReactNode;
}

export async function DashboardTelemetry({
  syncSlot,
  logsSlot,
}: DashboardTelemetryProps) {
  const [summaryRes, user] = await Promise.all([
    getDashboardSummary(),
    getServerCurrentUser(),
  ]);
  const isAdmin = user?.role === "admin";

  if (summaryRes.error || !summaryRes.data) {
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>ไม่สามารถโหลดข้อมูลภาพรวมได้</AlertTitle>
        <AlertDescription>
          <p>
            {summaryRes.error || "ดึงข้อมูลสรุปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"}
          </p>
          <DashboardRetryButton />
        </AlertDescription>
      </Alert>
    );
  }

  const data = summaryRes.data;
  const stats: KpiStats = {
    total: data.total ?? 0,
    completed: data.completed ?? 0,
    pending: data.pending ?? 0,
  };
  const recentRecords = data.recent_records ?? [];
  const pendingRecords = recentRecords
    .filter((r) => r.status !== "completed")
    .slice(0, 8);

  const completionPct =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  const pendingPct = stats.total > 0 ? 100 - completionPct : 0;
  const unassignedPending = data.unassigned_pending ?? 0;
  const proxyWarningCount = data.proxy_warning_count ?? 0;
  const oldestPendingLabel = data.oldest_pending_at
    ? formatThaiDateTime(data.oldest_pending_at)
    : null;

  return (
    <div className="space-y-6">
      {/* 3 KPI Cards */}
      <section
        aria-label="สรุปจำนวนคำขอ"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        {/* Pending Card (Most Prominent) */}
        <Link
          href="/requests"
          className="block rounded-xl border border-amber-500/40 bg-amber-500/5 px-6 py-5 transition-colors hover:border-amber-500/60 hover:bg-amber-500/10 dark:border-amber-400/35 dark:bg-amber-400/10 dark:hover:border-amber-400/55"
        >
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
            รอดำเนินการ
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-200">
            {stats.pending.toLocaleString("th-TH")}
          </p>
          <p className="mt-1 text-xs text-amber-700/80 dark:text-amber-300/80">
            คำขอที่ต้องจัดการ
            {oldestPendingLabel ? (
              <span className="tabular-nums">
                {" "}
                · เก่าสุด {oldestPendingLabel}
              </span>
            ) : null}
          </p>
          {(unassignedPending > 0 || proxyWarningCount > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-amber-800 dark:text-amber-200">
              {unassignedPending > 0 && (
                <span className="tabular-nums">
                  ยังไม่มอบหมาย {unassignedPending.toLocaleString("th-TH")}
                </span>
              )}
              {proxyWarningCount > 0 && (
                <span className="tabular-nums text-destructive">
                  ต้องตรวจข้อมูล {proxyWarningCount.toLocaleString("th-TH")}
                </span>
              )}
            </div>
          )}
        </Link>

        {/* Completed Card */}
        <Link
          href="/history"
          className="block rounded-xl border border-border bg-card px-6 py-5 transition-colors hover:bg-muted/40"
        >
          <p className="text-sm font-medium text-muted-foreground">
            เสร็จสิ้นแล้ว
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
            {stats.completed.toLocaleString("th-TH")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {completionPct}% ของคำขอทั้งหมด
          </p>
        </Link>

        {/* Total Card with thin ratio bar */}
        <Link
          href="/requests"
          className="flex flex-col justify-between rounded-xl border border-border bg-card px-6 py-5 transition-colors hover:bg-muted/40"
        >
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              คำขอทั้งหมด
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
              {stats.total.toLocaleString("th-TH")}
            </p>
          </div>
          <div
            role="img"
            aria-label={`เสร็จสิ้น ${completionPct}% ค้างอยู่ ${pendingPct}%`}
            className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            {stats.completed > 0 && (
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${completionPct}%` }}
              />
            )}
            {stats.pending > 0 && (
              <div
                className="h-full bg-amber-500/80 transition-all dark:bg-amber-400/80"
                style={{ width: `${pendingPct}%` }}
              />
            )}
          </div>
        </Link>
      </section>

      {/* Main 2-column area */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <RecentRequestsTable
            records={pendingRecords}
            pendingCount={stats.pending}
            totalCount={stats.total}
            showSyncLink={isAdmin}
          />
          <DailyIntakeChart data={data.daily_intake} />
        </div>

        <div className="space-y-4">
          <EntitlementMatrix
            total={stats.total}
            pending={stats.pending}
            pendingUsernameCount={data.pending_username_count}
            entitlementCounts={data.entitlement_counts}
            pendingEntitlementCounts={data.pending_entitlement_counts}
            records={recentRecords}
          />
          {syncSlot}
          {logsSlot}
        </div>
      </div>
    </div>
  );
}

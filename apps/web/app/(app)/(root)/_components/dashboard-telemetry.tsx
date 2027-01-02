import React from "react";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { AlertTriangle } from "lucide-react";
import { SummaryStrip } from "@/components/summary-strip";
import { StatusBadge } from "@/components/status-badge";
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
    <div className="space-y-5">
      {/* Ledger Summary Strip */}
      <section aria-label="สรุปจำนวนคำขอ" className="space-y-0">
        <SummaryStrip
          items={[
            {
              key: "pending",
              label: "รอดำเนินการ",
              value: stats.pending.toLocaleString("th-TH"),
              tone: stats.pending > 0 ? "pending" : "neutral",
              href: "/requests",
            },
            {
              key: "completed",
              label: "เสร็จสิ้นแล้ว",
              value: `${stats.completed.toLocaleString("th-TH")} (${completionPct}%)`,
              tone: "done",
              href: "/history",
            },
            {
              key: "total",
              label: "คำขอทั้งหมด",
              value: stats.total.toLocaleString("th-TH"),
              tone: "neutral",
              href: "/requests",
            },
          ]}
        />

        {(oldestPendingLabel ||
          unassignedPending > 0 ||
          proxyWarningCount > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-muted/30 px-4 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {oldestPendingLabel && (
                <span className="tabular-nums text-muted-foreground">
                  คำขอค้างเก่าสุด{" "}
                  <span className="font-medium text-foreground">
                    {oldestPendingLabel}
                  </span>
                </span>
              )}
              {unassignedPending > 0 && (
                <StatusBadge
                  tone="pending"
                  size="xs"
                  label={`ยังไม่มอบหมาย ${unassignedPending.toLocaleString("th-TH")}`}
                />
              )}
              {proxyWarningCount > 0 && (
                <StatusBadge
                  tone="rejected"
                  size="xs"
                  label={`ต้องตรวจข้อมูล ${proxyWarningCount.toLocaleString("th-TH")}`}
                />
              )}
            </div>
            <div
              role="img"
              aria-label={`เสร็จสิ้น ${completionPct}% ค้างอยู่ ${pendingPct}%`}
              className="flex h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-muted"
            >
              {stats.completed > 0 && (
                <div
                  className="h-full bg-primary"
                  style={{ width: `${completionPct}%` }}
                />
              )}
              {stats.pending > 0 && (
                <div
                  className="h-full bg-status-pending"
                  style={{ width: `${pendingPct}%` }}
                />
              )}
            </div>
          </div>
        )}
        {!(
          oldestPendingLabel ||
          unassignedPending > 0 ||
          proxyWarningCount > 0
        ) &&
          stats.total > 0 && (
            <div
              role="img"
              aria-label={`เสร็จสิ้น ${completionPct}% ค้างอยู่ ${pendingPct}%`}
              className="flex h-1 w-full overflow-hidden bg-muted"
            >
              {stats.completed > 0 && (
                <div
                  className="h-full bg-primary"
                  style={{ width: `${completionPct}%` }}
                />
              )}
              {stats.pending > 0 && (
                <div
                  className="h-full bg-status-pending"
                  style={{ width: `${pendingPct}%` }}
                />
              )}
            </div>
          )}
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

import React from "react";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { AlertTriangle } from "lucide-react";
import type { KpiStats } from "@/types/domain";
import { getDashboardSummary } from "../services/dashboard-service";
import { EntitlementMatrix } from "./entitlement-matrix";
import { RecentRequestsTable } from "./recent-requests-table";

interface DashboardTelemetryProps {
  syncSlot?: React.ReactNode;
}

export async function DashboardTelemetry({
  syncSlot,
}: DashboardTelemetryProps) {
  const summaryRes = await getDashboardSummary();

  if (summaryRes.error || !summaryRes.data) {
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>ไม่สามารถโหลดข้อมูลภาพรวมได้</AlertTitle>
        <AlertDescription>
          {summaryRes.error || "ดึงข้อมูลสรุปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"}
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
  const pendingRecords = recentRecords.filter((r) => r.status !== "completed");
  const queueRecords = (
    pendingRecords.length > 0 ? pendingRecords : recentRecords
  ).slice(0, 8);

  const completionPct =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  const pendingPct = stats.total > 0 ? 100 - completionPct : 0;

  return (
    <div className="space-y-6">
      {/* 3 KPI Cards */}
      <section
        aria-label="สรุปจำนวนคำขอ"
        className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]"
      >
        {/* Pending Card (Most Prominent) */}
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 px-6 py-5 dark:border-amber-400/35 dark:bg-amber-400/10">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
            รอดำเนินการ
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-200">
            {stats.pending.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-amber-700/80 dark:text-amber-300/80">
            คำขอที่ต้องจัดการ
          </p>
        </div>

        {/* Completed Card */}
        <div className="rounded-xl border border-border bg-card px-6 py-5">
          <p className="text-sm font-medium text-muted-foreground">
            เสร็จสิ้นแล้ว
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
            {stats.completed.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {completionPct}% ของคำขอทั้งหมด
          </p>
        </div>

        {/* Total Card with thin ratio bar */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card px-6 py-5">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              คำขอทั้งหมด
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
              {stats.total.toLocaleString()}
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
        </div>
      </section>

      {/* Main 2-column area */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <RecentRequestsTable
          records={queueRecords}
          pendingCount={stats.pending}
        />

        <div className="space-y-4">
          <EntitlementMatrix
            total={stats.total}
            entitlementCounts={data.entitlement_counts}
            records={recentRecords}
          />
          {syncSlot}
        </div>
      </div>
    </div>
  );
}

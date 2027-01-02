import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { Layers, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { DashboardOperations } from "./_components/dashboard-operations";
import {
  DashboardAuditLogsSkeleton,
  DashboardSyncStatusSkeleton,
  DashboardTelemetrySkeleton,
} from "./_components/dashboard-skeleton";
import { DashboardTelemetry } from "./_components/dashboard-telemetry";
import { RecentAuditLogs } from "./_components/recent-audit-logs";
import { SyncAlertBanner } from "./_components/sync-alert-banner";

export const metadata: Metadata = {
  title: "ภาพรวมระบบ",
};

export default async function DashboardPage() {
  const user = await getServerCurrentUser();
  const isAdmin = user?.role === "admin";
  const canViewLogs = isAdmin || user?.role === "audit";

  return (
    <div className="w-full min-w-0 space-y-5">
      <PageHeader
        title="ภาพรวมระบบ"
        description="คำขอสิทธิ์ที่ต้องจัดการวันนี้"
        actions={
          <>
            {isAdmin && (
              <Link
                href="/sync"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "min-h-9 gap-1.5",
                )}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                ซิงก์ข้อมูล
              </Link>
            )}
            <Link
              href="/requests"
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "min-h-9 gap-1.5",
              )}
            >
              <Layers className="size-4" aria-hidden="true" />
              ดูคิวคำขอ
            </Link>
          </>
        }
      />

      {isAdmin && (
        <Suspense fallback={null}>
          <SyncAlertBanner />
        </Suspense>
      )}

      <Suspense fallback={<DashboardTelemetrySkeleton />}>
        <DashboardTelemetry
          syncSlot={
            isAdmin ? (
              <Suspense fallback={<DashboardSyncStatusSkeleton />}>
                <DashboardOperations />
              </Suspense>
            ) : null
          }
          logsSlot={
            canViewLogs ? (
              <Suspense fallback={<DashboardAuditLogsSkeleton />}>
                <RecentAuditLogs />
              </Suspense>
            ) : null
          }
        />
      </Suspense>
    </div>
  );
}

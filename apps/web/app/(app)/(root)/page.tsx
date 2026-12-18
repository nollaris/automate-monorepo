import { Suspense } from "react";
import type { Metadata } from "next";
import { DashboardOperations } from "@/features/dashboard/components/dashboard-operations";
import {
  DashboardSyncStatusSkeleton,
  DashboardTelemetrySkeleton,
} from "@/features/dashboard/components/dashboard-skeleton";
import { DashboardTelemetry } from "@/features/dashboard/components/dashboard-telemetry";

export const metadata: Metadata = {
  title: "ภาพรวมระบบ",
};

export default function DashboardPage() {
  return (
    <div className="w-full min-w-0 space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-bold text-foreground">ภาพรวมระบบ</h1>
        <p className="text-sm text-muted-foreground">
          คำขอสิทธิ์ที่ต้องจัดการวันนี้
        </p>
      </header>

      <Suspense fallback={<DashboardTelemetrySkeleton />}>
        <DashboardTelemetry
          syncSlot={
            <Suspense fallback={<DashboardSyncStatusSkeleton />}>
              <DashboardOperations />
            </Suspense>
          }
        />
      </Suspense>
    </div>
  );
}

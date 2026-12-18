import { Suspense } from "react";
import type { Metadata } from "next";
import { DashboardControlsLoader } from "@/features/dashboard/components/dashboard-controls-loader";
import { DashboardOperations } from "@/features/dashboard/components/dashboard-operations";
import {
  DashboardControlsSkeleton,
  DashboardOperationsSkeleton,
  DashboardTelemetrySkeleton,
} from "@/features/dashboard/components/dashboard-skeleton";
import { DashboardTelemetry } from "@/features/dashboard/components/dashboard-telemetry";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ hospital?: string }>;
}) {
  const params = await searchParams;
  const hospital = params.hospital?.trim() || "all";

  return (
    <div className="w-full min-w-0 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            Provisioning command desk
          </h1>
          <p className="text-xs text-muted-foreground">
            Hospital IT account intake, entitlement demand, and queue readiness
          </p>
        </div>

        <Suspense fallback={<DashboardControlsSkeleton />}>
          <DashboardControlsLoader hospital={hospital} />
        </Suspense>
      </div>

      <Suspense key={hospital} fallback={<DashboardTelemetrySkeleton />}>
        <DashboardTelemetry
          hospital={hospital}
          operationsSlot={
            <Suspense fallback={<DashboardOperationsSkeleton />}>
              <DashboardOperations />
            </Suspense>
          }
        />
      </Suspense>
    </div>
  );
}

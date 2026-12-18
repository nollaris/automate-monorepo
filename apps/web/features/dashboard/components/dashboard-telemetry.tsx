import React from "react";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { AlertTriangle } from "lucide-react";
import type { KpiStats } from "@/types/domain";
import {
  getDashboardFilterOptions,
  getDashboardSummary,
} from "../services/dashboard-service";
import { EntitlementMatrix } from "./entitlement-matrix";
import { IntakeVelocityChart } from "./intake-velocity-chart";
import { QueueHero } from "./queue-hero";
import { RecentRequestsTable } from "./recent-requests-table";

interface DashboardTelemetryProps {
  hospital?: string;
  operationsSlot?: React.ReactNode;
}

export async function DashboardTelemetry({
  hospital = "all",
  operationsSlot,
}: DashboardTelemetryProps) {
  const [summaryRes, filtersRes] = await Promise.all([
    getDashboardSummary(hospital),
    getDashboardFilterOptions(),
  ]);

  if (summaryRes.error || !summaryRes.data) {
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>Unable to load dashboard telemetry</AlertTitle>
        <AlertDescription>
          {summaryRes.error || "Failed to fetch dashboard summary."}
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
  const hospitalOptions = filtersRes.data?.hospitals ?? [];
  const selectedHospital =
    hospital !== "all"
      ? hospitalOptions.find((h) => h.code === hospital)
      : undefined;
  const selectedHospitalLabel =
    hospital !== "all"
      ? selectedHospital
        ? `${selectedHospital.code} — ${selectedHospital.name_th}`
        : hospital
      : undefined;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <QueueHero stats={stats} hospitalLabel={selectedHospitalLabel} />
        </div>
        <div className="lg:col-span-7">
          <IntakeVelocityChart
            dailyIntake={data.daily_intake}
            records={recentRecords}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <EntitlementMatrix
            total={stats.total}
            entitlementCounts={data.entitlement_counts}
            records={recentRecords}
          />
        </div>
        <div className="lg:col-span-7">{operationsSlot}</div>
      </div>

      <RecentRequestsTable
        records={recentRecords}
        pendingCount={stats.pending}
      />
    </>
  );
}

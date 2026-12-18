import { Suspense } from "react";
import type { Metadata } from "next";
import { LogsDataTable } from "@/features/logs/components/logs-data-table";
import { LogsTableSkeleton } from "@/features/logs/components/logs-skeleton";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export default function LogsPage() {
  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">
            Audit Logs
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Immutable audit trails of authentication events, user updates, sync
            operations, and database activity
          </p>
        </div>
      </div>

      <Suspense fallback={<LogsTableSkeleton />}>
        <LogsDataTable />
      </Suspense>
    </div>
  );
}

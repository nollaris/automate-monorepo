"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import { DataTable } from "@repo/ui/components/data-table";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { ArrowRight, Inbox } from "lucide-react";
import { recentRequestColumns } from "./columns";

interface RecentRequestsTableProps {
  records: RequestRecord[];
}

export const RecentRequestsTable: React.FC<RecentRequestsTableProps> = ({
  records,
}) => {
  const [queueFilter, setQueueFilter] = useState<"pending" | "all">("pending");

  const pendingCount = useMemo(
    () => records.filter((r) => r.status !== "completed").length,
    [records],
  );

  const visibleRecords = useMemo(() => {
    if (queueFilter === "pending") {
      return records.filter((r) => r.status !== "completed");
    }
    return records;
  }, [records, queueFilter]);

  return (
    <DataTable
      columns={recentRequestColumns}
      data={visibleRecords}
      getRowId={(r, idx) => r["Ref No"] || String(idx)}
      features={{ enableSorting: true, enableHiding: false }}
      toolbar={() => (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xs sm:text-sm font-semibold text-foreground tracking-tight">
              Recent Provisioning Queue
            </h2>
            <Tabs
              value={queueFilter}
              onValueChange={(val) => {
                if (val === "pending" || val === "all") {
                  setQueueFilter(val);
                }
              }}
            >
              <TabsList className="h-7">
                <TabsTrigger value="pending" className="text-xs px-2">
                  Needs action ({pendingCount})
                </TabsTrigger>
                <TabsTrigger value="all" className="text-xs px-2">
                  All recent ({records.length})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Link
            href="/requests"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded self-start sm:self-auto"
          >
            <span>Open full queue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
      emptyState={
        <div className="px-6 py-12 text-center text-muted-foreground">
          <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center mx-auto mb-2 text-muted-foreground">
            <Inbox className="w-4 h-4" />
          </div>
          <p className="text-xs font-semibold text-foreground">
            {queueFilter === "pending"
              ? "No pending requests in recent queue"
              : "Queue is clear"}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {queueFilter === "pending"
              ? "Switch to All recent or open the full queue to review completed items."
              : "Import requests or sync to ingest new provisioning tasks."}
          </p>
        </div>
      }
    />
  );
};

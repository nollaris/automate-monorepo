"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import { DataTable } from "@repo/ui/components/data-table";
import { ArrowRight, Inbox } from "lucide-react";
import { recentRequestColumns } from "./columns";

interface RecentRequestsTableProps {
  records: RequestRecord[];
}

export const RecentRequestsTable: React.FC<RecentRequestsTableProps> = ({
  records,
}) => {
  return (
    <DataTable
      columns={recentRequestColumns}
      data={records}
      getRowId={(r, idx) => r["Ref No"] || String(idx)}
      features={{ enableSorting: true, enableHiding: false }}
      toolbar={() => (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs sm:text-sm font-semibold text-foreground tracking-tight">
              Recent Provisioning Queue
            </h2>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
              {records.length} items
            </span>
          </div>

          <Link
            href="/requests"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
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
            Queue is clear
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Import requests or sync to ingest new provisioning tasks.
          </p>
        </div>
      }
    />
  );
};

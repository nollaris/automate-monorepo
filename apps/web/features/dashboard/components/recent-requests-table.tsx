"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types/domain";
import { Button } from "@repo/ui/components/button";
import { DataTable } from "@repo/ui/components/data-table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { ArrowUpRight, Inbox } from "lucide-react";
import { recentRequestColumns } from "./columns";

interface RecentRequestsTableProps {
  records: RequestRecord[];
  pendingCount: number;
}

export const RecentRequestsTable: React.FC<RecentRequestsTableProps> = ({
  records,
  pendingCount,
}) => {
  return (
    <DataTable
      columns={recentRequestColumns}
      data={records}
      getRowId={(r, idx) => r["Ref No"] || String(idx)}
      features={{ enableSorting: true, enableHiding: false }}
      toolbar={() => (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Priority action queue
            </h2>
            <p className="text-xs text-muted-foreground">
              Pending requests surface first, followed by newest intake (
              {pendingCount.toLocaleString()} awaiting action)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link href="/history" />}
            >
              <span>Completed history</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/requests" />}
            >
              <span>Open full queue</span>
              <ArrowUpRight data-icon="inline-end" />
            </Button>
          </div>
        </div>
      )}
      emptyState={
        <Empty className="py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox />
            </EmptyMedia>
            <EmptyTitle>Queue is clear</EmptyTitle>
            <EmptyDescription>
              Import PDF forms or run Portal Sync to ingest new provisioning
              requests.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      }
    />
  );
};

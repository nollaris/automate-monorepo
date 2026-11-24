"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import { Button } from "@repo/ui/components/button";
import { DataTable } from "@repo/ui/components/data-table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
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
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight">
            Recent Provisioning Queue
          </h2>

          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/requests" />}
          >
            <span>Open full queue</span>
            <ArrowRight />
          </Button>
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
              Import requests or sync to ingest new provisioning tasks.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      }
    />
  );
};

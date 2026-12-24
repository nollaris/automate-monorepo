"use client";

import React from "react";
import Link from "next/link";
import type { SyncHistoryItem } from "@/lib/api/sync";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { Eye } from "lucide-react";

import {
  formatSyncTimestamp,
  getStatusLabel,
  getStatusVariant,
  getSuccessFailureCounts,
} from "../utils/sync-status";

export const SYNC_COLUMN_LABELS: Record<string, string> = {
  id: "รหัสงาน",
  scope: "เครือข่ายพอร์ทัล",
  started_at: "เวลาเริ่ม",
  finished_at: "เวลาเสร็จ",
  records_count: "คำขอ",
  counts: "สำเร็จและล้มเหลว",
  status: "สถานะ",
  logs: "รายละเอียด",
};

export {
  formatSyncTimestamp,
  getStatusLabel,
  getStatusVariant,
  getSuccessFailureCounts,
};

export function getSyncHistoryColumns(): ColumnDef<SyncHistoryItem>[] {
  return [
    {
      accessorKey: "id",
      enableHiding: false,
      header: "รหัสงาน",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <span
          className="font-mono text-xs font-semibold text-foreground"
          title={row.original.id}
        >
          #{row.original.id.slice(0, 8)}
        </span>
      ),
    },
    {
      accessorKey: "scope",
      header: "เครือข่ายพอร์ทัล",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="font-mono">
            {row.original.scope || "-"}
          </Badge>
          {row.original.source && (
            <span className="text-xs text-muted-foreground">
              ({row.original.source})
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "started_at",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="เวลาเริ่ม" />
      ),
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {formatSyncTimestamp(row.original.started_at)}
        </span>
      ),
    },
    {
      accessorKey: "finished_at",
      header: "เวลาเสร็จ",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {formatSyncTimestamp(row.original.finished_at)}
        </span>
      ),
    },
    {
      accessorKey: "records_count",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="คำขอ"
          className="justify-end"
        />
      ),
      meta: { headerClassName: "text-right", cellClassName: "text-right" },
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium tabular-nums text-foreground">
          {row.original.records_count ?? 0}
        </span>
      ),
    },
    {
      id: "counts",
      enableSorting: false,
      header: "สำเร็จ / ล้มเหลว",
      meta: { headerClassName: "text-right", cellClassName: "text-right" },
      cell: ({ row }) => {
        const { success, failure } = getSuccessFailureCounts(row.original);
        return (
          <span className="font-mono text-xs tabular-nums">
            <span className="font-medium text-foreground">{success}</span>
            <span className="mx-1 text-muted-foreground">/</span>
            <span
              className={
                failure > 0
                  ? "font-medium text-destructive"
                  : "text-muted-foreground"
              }
            >
              {failure}
            </span>
          </span>
        );
      },
    },
    {
      accessorKey: "status",
      header: "สถานะ",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <Badge
          variant={getStatusVariant(row.original.status)}
          title={row.original.message || undefined}
        >
          {getStatusLabel(row.original.status)}
        </Badge>
      ),
    },
    {
      id: "logs",
      enableSorting: false,
      enableHiding: false,
      header: "รายละเอียด",
      meta: {
        headerClassName: "w-16 text-right",
        cellClassName: "text-right",
      },
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="icon-xs"
          nativeButton={false}
          render={
            <Link href={`/sync/${encodeURIComponent(row.original.id)}`} />
          }
          aria-label={`ดูรายละเอียดงานซิงก์ ${row.original.id}`}
          title="ดูรายละเอียด"
        >
          <Eye />
        </Button>
      ),
    },
  ];
}

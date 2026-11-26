"use client";

import React from "react";
import type { SyncHistoryItem } from "@/lib/api";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { FileText } from "lucide-react";

export const SYNC_COLUMN_LABELS: Record<string, string> = {
  id: "Execution ID",
  scope: "Portal / Network",
  started_at: "Started",
  finished_at: "Completed",
  records_count: "Requests",
  counts: "Success / Failed",
  status: "Status",
  logs: "Logs",
};

export function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}:${ss}`;
}

function getStatusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status.toLowerCase()) {
    case "completed":
      return "secondary";
    case "running":
      return "default";
    case "error":
    case "failed":
      return "destructive";
    default:
      return "outline";
  }
}

function getStatusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "Completed";
    case "running":
      return "Running";
    case "cancelled":
      return "Cancelled";
    case "error":
    case "failed":
      return "Failed";
    default:
      return status || "Unknown";
  }
}

function getSuccessFailureCounts(item: SyncHistoryItem): {
  success: number;
  failure: number;
} {
  const status = item.status.toLowerCase();
  if (status === "error" || status === "failed") {
    return { success: 0, failure: Math.max(1, item.records_count || 0) };
  }
  return { success: item.records_count ?? 0, failure: 0 };
}

export function getSyncHistoryColumns(
  onViewLogs: (item: SyncHistoryItem) => void,
): ColumnDef<SyncHistoryItem>[] {
  return [
    {
      accessorKey: "id",
      enableHiding: false,
      header: "Execution ID",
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
      header: "Portal / Network",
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
        <DataTableColumnHeader column={column} title="Started" />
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
      header: "Completed",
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
          title="Requests"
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
      header: "Success / Failed",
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
      header: "Status",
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
      header: "Logs",
      meta: {
        headerClassName: "w-16 text-right",
        cellClassName: "text-right",
      },
      cell: ({ row }) =>
        row.original.logs ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onViewLogs(row.original)}
            aria-label={`View logs for execution ${row.original.id}`}
            title="View sanitized logs"
          >
            <FileText />
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">-</span>
        ),
    },
  ];
}

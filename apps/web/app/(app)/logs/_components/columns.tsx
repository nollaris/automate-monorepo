"use client";

import React from "react";
import type { AuditLog } from "@/lib/api";
import { formatThaiDateTime } from "@/lib/date";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { Eye } from "lucide-react";

export const LOG_COLUMN_LABELS: Record<string, string> = {
  timestamp: "Timestamp",
  action: "Action",
  username: "Actor",
  target: "Target",
  ip_address: "IP Address",
  status: "Status",
  details: "Details",
};

function getActionDotColor(action: string) {
  if (action.startsWith("AUTH_")) return "bg-ad-blue";
  if (
    action.startsWith("DB_") ||
    action.includes("DELETE") ||
    action.includes("CLEAR")
  ) {
    return "bg-destructive";
  }
  if (action.startsWith("USER_")) return "bg-done";
  if (action.startsWith("SYNC_")) return "bg-mail-violet";
  return "bg-muted-foreground";
}

interface GetLogColumnsOptions {
  onSelectLog: (log: AuditLog) => void;
}

export function getLogColumns({
  onSelectLog,
}: GetLogColumnsOptions): ColumnDef<AuditLog>[] {
  return [
    {
      accessorKey: "timestamp",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="Timestamp"
          className="font-mono"
        />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
          {formatThaiDateTime(row.original.timestamp, { includeSeconds: true })}
        </span>
      ),
    },
    {
      accessorKey: "action",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Action" />
      ),
      cell: ({ row }) => {
        const action = row.original.action;
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-foreground whitespace-nowrap">
            <span
              className={`w-1.5 h-1.5 rounded-full ${getActionDotColor(action)}`}
            />
            <span>{action}</span>
          </span>
        );
      },
    },
    {
      accessorKey: "username",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Actor" />
      ),
      cell: ({ row }) => {
        const log = row.original;
        return (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="font-mono font-medium text-foreground">
              {log.username || "System"}
            </span>
            {log.role && (
              <span className="text-[10px] px-1 py-0.5 rounded bg-muted text-muted-foreground font-mono uppercase">
                {log.role}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "target",
      enableSorting: false,
      header: () => <span className="font-mono">Target</span>,
      cell: ({ row }) => {
        const log = row.original;
        return (
          <span className="font-mono text-[11px] text-muted-foreground">
            {log.target_type
              ? `${log.target_type}:${log.target_id || ""}`
              : "-"}
          </span>
        );
      },
    },
    {
      accessorKey: "ip_address",
      header: () => <span className="font-mono">IP Address</span>,
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
          {row.original.ip_address || "internal"}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Status" />
      ),
      meta: {
        headerClassName: "text-center",
        cellClassName: "text-center whitespace-nowrap",
      },
      cell: ({ row }) => {
        const status = row.original.status;
        const isSuccess = status === "success";
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isSuccess ? "bg-done" : "bg-destructive"
              }`}
            />
            <span className={isSuccess ? "text-done" : "text-destructive"}>
              {status}
            </span>
          </span>
        );
      },
    },
    {
      id: "details",
      enableSorting: false,
      enableHiding: false,
      header: "Details",
      meta: {
        headerClassName: "text-right",
        cellClassName: "text-right whitespace-nowrap",
      },
      cell: ({ row }) => (
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => onSelectLog(row.original)}
        >
          <Eye className="w-3 h-3 text-muted-foreground" />
          <span>View</span>
        </Button>
      ),
    },
  ];
}

"use client";

import React from "react";
import type { AuditLog } from "@/lib/api";
import { formatThaiDateTime } from "@/lib/date";
import { Badge } from "@repo/ui/components/badge";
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
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono whitespace-nowrap">
          {row.original.action}
        </Badge>
      ),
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
              <Badge variant="secondary" className="font-mono uppercase">
                {log.role}
              </Badge>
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
          <Badge variant={isSuccess ? "secondary" : "destructive"}>
            {status}
          </Badge>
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
          variant="ghost"
          size="icon-xs"
          onClick={() => onSelectLog(row.original)}
          aria-label={`View details for event ${row.original.id}`}
          title="View details"
        >
          <Eye />
        </Button>
      ),
    },
  ];
}

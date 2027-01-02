"use client";

import React from "react";
import Link from "next/link";
import type { AuditLog } from "@/lib/api/audit";
import { formatThaiDateTime } from "@/lib/date";
import { getAuditActionLabel, getLogStatusLabel } from "@/lib/display-labels";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { Eye } from "lucide-react";

export const LOG_COLUMN_LABELS: Record<string, string> = {
  timestamp: "วันเวลา",
  action: "กิจกรรม",
  username: "ผู้ดำเนินการ",
  target: "เป้าหมาย",
  status: "สถานะ",
  details: "รายละเอียด",
};

export interface GetLogColumnsOptions {
  getViewHref?: (id: number) => string;
}

export function getLogColumns(
  options?: GetLogColumnsOptions,
): ColumnDef<AuditLog>[] {
  return [
    {
      accessorKey: "timestamp",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title="วันเวลา"
          className="font-mono"
        />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
          {formatThaiDateTime(row.original.timestamp, { includeSeconds: true })}
        </span>
      ),
    },
    {
      accessorKey: "action",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="กิจกรรม" />
      ),
      cell: ({ row }) => (
        <span className="text-xs font-medium text-foreground whitespace-nowrap">
          {getAuditActionLabel(row.original.action)}
        </span>
      ),
    },
    {
      accessorKey: "username",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ผู้ดำเนินการ" />
      ),
      cell: ({ row }) => (
        <span className="font-mono font-medium text-foreground whitespace-nowrap">
          {row.original.username || "ระบบ"}
        </span>
      ),
    },
    {
      id: "target",
      enableSorting: false,
      header: () => <span className="font-mono">เป้าหมาย</span>,
      cell: ({ row }) => {
        const log = row.original;
        return (
          <span className="font-mono text-xs text-muted-foreground">
            {log.target_type
              ? `${log.target_type}:${log.target_id || ""}`
              : "-"}
          </span>
        );
      },
    },
    {
      accessorKey: "status",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="สถานะ" />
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
            {getLogStatusLabel(status)}
          </Badge>
        );
      },
    },
    {
      id: "details",
      enableSorting: false,
      enableHiding: false,
      header: "รายละเอียด",
      meta: {
        headerClassName: "text-right",
        cellClassName: "text-right whitespace-nowrap",
      },
      cell: ({ row }) => {
        const href = options?.getViewHref
          ? options.getViewHref(row.original.id)
          : `/logs/${row.original.id}`;
        return (
          <Button
            variant="ghost"
            size="icon-xs"
            nativeButton={false}
            render={<Link href={href} />}
            aria-label={`ดูรายละเอียดเหตุการณ์ ${row.original.id}`}
            title="ดูรายละเอียด"
          >
            <Eye />
          </Button>
        );
      },
    },
  ];
}

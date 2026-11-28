"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import { formatThaiDateTime } from "@/lib/date";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { ScopeBadgesList } from "@/components/scope-badges";

export const recentRequestColumns: ColumnDef<RequestRecord>[] = [
  {
    accessorKey: "Ref No",
    enableHiding: false,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Reference" />
    ),
    cell: ({ row }) => {
      const refNo = row.original["Ref No"];
      const targetKey = row.original.id ?? encodeURIComponent(refNo);
      return (
        <Link
          href={`/requests/${targetKey}`}
          className="font-mono font-medium text-foreground hover:underline whitespace-nowrap"
        >
          {refNo}
        </Link>
      );
    },
    meta: { headerClassName: "whitespace-nowrap" },
  },
  {
    id: "requester",
    accessorFn: (row) =>
      row["ชื่อผู้ขอ (ภาษาไทย)"] || row["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Requester" />
    ),
    cell: ({ row }) => (
      <span className="font-medium whitespace-nowrap">
        {row.original["ชื่อผู้ขอ (ภาษาไทย)"] ||
          row.original["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
          "-"}
      </span>
    ),
  },
  {
    id: "scope",
    enableSorting: false,
    header: "Scope",
    cell: ({ row }) => <ScopeBadgesList record={row.original} />,
  },
  {
    accessorKey: "status",
    header: "Status",
    meta: {
      headerClassName: "text-center",
      cellClassName: "text-center whitespace-nowrap",
    },
    cell: ({ row }) => {
      const r = row.original;
      const isCompleted = r.status === "completed";
      return (
        <div className="inline-flex flex-col items-center gap-0.5">
          <Badge variant={isCompleted ? "secondary" : "outline"}>
            {isCompleted ? "Provisioned" : "Pending"}
          </Badge>
          {isCompleted && r.completed_by_username && (
            <span className="font-mono text-[10px] text-muted-foreground">
              by {r.completed_by_username}
            </span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "created_at",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Logged At" />
    ),
    cell: ({ row }) => (
      <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
        {formatThaiDateTime(row.original.created_at)}
      </span>
    ),
  },
  {
    id: "action",
    enableSorting: false,
    enableHiding: false,
    header: "Action",
    meta: {
      headerClassName: "text-right",
      cellClassName: "text-right whitespace-nowrap",
    },
    cell: ({ row }) => {
      const r = row.original;
      const isCompleted = r.status === "completed";
      return (
        <Button
          variant="secondary"
          size="xs"
          nativeButton={false}
          render={
            <Link
              href={`/requests/${r.id ?? encodeURIComponent(r["Ref No"])}`}
            />
          }
        >
          {isCompleted ? "View" : "Provision"}
        </Button>
      );
    },
  },
];

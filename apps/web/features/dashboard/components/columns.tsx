"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types/domain";
import { formatThaiDateTime } from "@/lib/date";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { ScopeBadgesList } from "@/components/shared/scope-badges";
import { cn } from "@repo/ui/lib/utils";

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
          className="font-mono text-xs font-semibold text-foreground hover:text-primary hover:underline whitespace-nowrap"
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
      row["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || row["ชื่อผู้ขอ (ภาษาไทย)"] || "-",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Requester" />
    ),
    cell: ({ row }) => {
      const en = row.original["ชื่อผู้ขอ (ภาษาอังกฤษ)"];
      const th = row.original["ชื่อผู้ขอ (ภาษาไทย)"];
      return (
        <div className="min-w-36 max-w-56">
          <p className="truncate text-sm font-medium text-foreground">
            {en || th || "-"}
          </p>
          {en && th && (
            <p className="truncate text-xs text-muted-foreground">{th}</p>
          )}
        </div>
      );
    },
  },
  {
    id: "hospital",
    enableSorting: false,
    header: "Hospital",
    cell: ({ row }) => {
      const r = row.original;
      const list =
        r.hospitals && r.hospitals.length > 0
          ? r.hospitals.map((h) => ({
              code: h.code || h.name_th,
              name: h.name_th || h.code,
            }))
          : r["โรงพยาบาล"]
            ? r["โรงพยาบาล"]
                .split(",")
                .map((h) => h.trim())
                .filter(Boolean)
                .map((name) => ({ code: name, name }))
            : [];

      if (list.length === 0) {
        return <span className="text-xs text-muted-foreground">-</span>;
      }

      return (
        <div className="flex max-w-36 flex-wrap items-center gap-1">
          {list.map((hosp, idx) => (
            <Badge
              key={`${hosp.code}-${idx}`}
              variant="outline"
              title={hosp.name}
              className="font-mono text-[11px]"
            >
              {hosp.code}
            </Badge>
          ))}
        </div>
      );
    },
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
          <Badge
            variant="outline"
            className={cn(
              isCompleted
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
            )}
          >
            {isCompleted ? "Provisioned" : "Pending"}
          </Badge>
          {isCompleted && r.completed_by_username && (
            <span className="font-mono text-[11px] text-muted-foreground">
              {r.completed_by_username}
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
      <span className="font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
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
          variant={isCompleted ? "ghost" : "secondary"}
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

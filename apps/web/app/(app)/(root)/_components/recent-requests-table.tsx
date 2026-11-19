"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import {
  DataTable,
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { Badge } from "@repo/ui/components/badge";
import { ArrowRight, Inbox, Mail, Server, Globe } from "lucide-react";

interface RecentRequestsTableProps {
  records: RequestRecord[];
}

function formatDate(isoString?: string) {
  if (!isoString) return "-";
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString("th-TH", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

export const RecentRequestsTable: React.FC<RecentRequestsTableProps> = ({
  records,
}) => {
  const columns = useMemo<ColumnDef<RequestRecord>[]>(
    () => [
      {
        accessorKey: "Ref No",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Reference" />
        ),
        cell: ({ row }) => {
          const refNo = row.original["Ref No"];
          return (
            <Link
              href={`/requests/${encodeURIComponent(refNo)}/view`}
              className="font-mono font-medium text-foreground hover:text-primary hover:underline whitespace-nowrap"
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
          <span className="text-foreground font-medium whitespace-nowrap">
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
        cell: ({ row }) => {
          const r = row.original;
          const hasAd =
            r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y";
          const hasEmail =
            r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y";
          const hasInternet = r["Internet"]?.trim().toUpperCase() === "Y";

          return (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              {hasAd && (
                <Badge
                  variant="cobalt"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="Active Directory Account"
                  icon={<Server className="w-2.5 h-2.5" />}
                >
                  AD
                </Badge>
              )}
              {hasEmail && (
                <Badge
                  variant="violet"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="Exchange Mailbox"
                  icon={<Mail className="w-2.5 h-2.5" />}
                >
                  Mail
                </Badge>
              )}
              {hasInternet && (
                <Badge
                  variant="neutral"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="Internet Access"
                  icon={<Globe className="w-2.5 h-2.5" />}
                >
                  Net
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        meta: { headerClassName: "text-center", cellClassName: "text-center whitespace-nowrap" },
        cell: ({ row }) => {
          const r = row.original;
          const isCompleted = r.status === "completed";
          return (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isCompleted ? "bg-done" : "bg-pending"
                  }`}
                />
                <span className={isCompleted ? "text-done" : "text-pending"}>
                  {isCompleted ? "Provisioned" : "Pending"}
                </span>
              </span>
              {isCompleted && r.completed_by_username && (
                <div className="font-mono text-[10px] text-muted-foreground mt-0.5">
                  by {r.completed_by_username}
                </div>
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
            {formatDate(row.original.created_at)}
          </span>
        ),
      },
      {
        id: "action",
        enableSorting: false,
        header: "Action",
        meta: { headerClassName: "text-right", cellClassName: "text-right whitespace-nowrap" },
        cell: ({ row }) => {
          const r = row.original;
          const isCompleted = r.status === "completed";
          return (
            <Link
              href={`/requests/${encodeURIComponent(r["Ref No"])}/view`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-secondary hover:bg-muted/80 text-secondary-foreground transition"
            >
              <span>{isCompleted ? "View" : "Provision"}</span>
            </Link>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="bg-card rounded-md border border-border overflow-hidden flex flex-col w-full shadow-xs">
      {/* Table Toolbar */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-3 bg-background/60">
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
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <span>Open full queue</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <DataTable
        columns={columns}
        data={records}
        getRowId={(r, idx) => r["Ref No"] || String(idx)}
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
    </div>
  );
};

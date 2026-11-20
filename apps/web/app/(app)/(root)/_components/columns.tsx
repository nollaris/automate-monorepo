"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import { formatThaiDateTime } from "@/lib/date";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Globe, Mail, Server, Shield, Wifi } from "lucide-react";

export const recentRequestColumns: ColumnDef<RequestRecord>[] = [
  {
    accessorKey: "Ref No",
    enableHiding: false,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Reference" />
    ),
    cell: ({ row }) => {
      const refNo = row.original["Ref No"];
      return (
        <Link
          href={`/requests/${encodeURIComponent(refNo)}`}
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
      const hasAd = r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y";
      const hasEmail =
        r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y";
      const hasInternet = r["Internet"]?.trim().toUpperCase() === "Y";
      const hasWebApp =
        r["External Web App"]?.trim().toUpperCase() === "Y";
      const hasVpn =
        r["VPN (เฉพาะรังสีแพทย์)"]?.trim().toUpperCase() === "Y";

      return (
        <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
          {hasAd && (
            <StatusBadge
              tone="ad"
              className="px-1.5 py-0.5 text-[10px] font-mono"
              title="Active Directory Domain Account"
              icon={<Server className="w-3 h-3" />}
            >
              AD
            </StatusBadge>
          )}
          {hasEmail && (
            <StatusBadge
              tone="mailbox"
              className="px-1.5 py-0.5 text-[10px] font-mono"
              title="Exchange Online / O365 Mailbox"
              icon={<Mail className="w-3 h-3" />}
            >
              Mailbox
            </StatusBadge>
          )}
          {hasInternet && (
            <StatusBadge
              tone="neutral"
              className="px-1.5 py-0.5 text-[10px] font-mono"
              title="Internet Access"
              icon={<Wifi className="w-2.5 h-2.5" />}
            >
              Net
            </StatusBadge>
          )}
          {hasWebApp && (
            <StatusBadge
              tone="neutral"
              className="px-1.5 py-0.5 text-[10px] font-mono"
              title="External Web App"
              icon={<Globe className="w-2.5 h-2.5" />}
            >
              Web
            </StatusBadge>
          )}
          {hasVpn && (
            <StatusBadge
              tone="neutral"
              className="px-1.5 py-0.5 text-[10px] font-mono"
              title="Radiology VPN"
              icon={<Shield className="w-2.5 h-2.5" />}
            >
              VPN
            </StatusBadge>
          )}
          {!hasAd && !hasEmail && !hasInternet && !hasWebApp && !hasVpn && (
            <span className="text-muted-foreground text-[10px]">-</span>
          )}
        </div>
      );
    },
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
        <Link
          href={`/requests/${encodeURIComponent(r["Ref No"])}`}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-secondary hover:bg-muted/80 text-secondary-foreground transition"
        >
          <span>{isCompleted ? "View" : "Provision"}</span>
        </Link>
      );
    },
  },
];

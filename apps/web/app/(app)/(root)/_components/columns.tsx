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
            <Badge
              variant="secondary"
              title="Active Directory Domain Account"
              className="font-mono"
            >
              <Server data-icon="inline-start" />
              AD
            </Badge>
          )}
          {hasEmail && (
            <Badge
              variant="secondary"
              title="Exchange Online / O365 Mailbox"
              className="font-mono"
            >
              <Mail data-icon="inline-start" />
              Mailbox
            </Badge>
          )}
          {hasInternet && (
            <Badge
              variant="outline"
              title="Internet Access"
              className="font-mono"
            >
              <Wifi data-icon="inline-start" />
              Net
            </Badge>
          )}
          {hasWebApp && (
            <Badge
              variant="outline"
              title="External Web App"
              className="font-mono"
            >
              <Globe data-icon="inline-start" />
              Web
            </Badge>
          )}
          {hasVpn && (
            <Badge
              variant="outline"
              title="Radiology VPN"
              className="font-mono"
            >
              <Shield data-icon="inline-start" />
              VPN
            </Badge>
          )}
          {!hasAd && !hasEmail && !hasInternet && !hasWebApp && !hasVpn && (
            <span className="text-muted-foreground text-xs">-</span>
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
          render={<Link href={`/requests/${encodeURIComponent(r["Ref No"])}`} />}
        >
          {isCompleted ? "View" : "Provision"}
        </Button>
      );
    },
  },
];

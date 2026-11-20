"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import { formatThaiDateTime } from "@/lib/date";
import { StatusBadge } from "@/components/status-badge";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  ExternalLink,
  Globe,
  Mail,
  MoreVertical,
  Server,
  Shield,
  Trash2,
  Wifi,
} from "lucide-react";

export const REQUEST_COLUMN_LABELS: Record<string, string> = {
  "Ref No": "Request No.",
  "ประเภทการขอ": "Type",
  requester: "Requester",
  hospital: "Hospital",
  scope: "Scope",
  assignees: "Assignees",
  status: "Status",
  created_at: "Logged At",
  actions: "Actions",
};

interface GetRequestColumnsOptions {
  canEdit: boolean;
  isAdmin: boolean;
  getViewHref?: (refNo: string) => string;
  onToggleStatus: (refNo: string) => void;
  onRequestStatusChange?: (record: RequestRecord) => void;
  onDeleteRecord: (refNo: string) => void;
}

export function getRequestColumns({
  canEdit,
  isAdmin,
  getViewHref,
  onToggleStatus,
  onRequestStatusChange,
  onDeleteRecord,
}: GetRequestColumnsOptions): ColumnDef<RequestRecord>[] {
  return [
    {
      accessorKey: "Ref No",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Request No." />
      ),
      cell: ({ row }) => (
        <span className="font-mono font-semibold text-foreground whitespace-nowrap">
          {row.original["Ref No"]}
        </span>
      ),
    },
    {
      accessorKey: "ประเภทการขอ",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Type" />
      ),
      cell: ({ row }) => (
        <StatusBadge tone="neutral" className="px-1.5 py-0 text-[10px] whitespace-nowrap">
          {row.original["ประเภทการขอ"]}
        </StatusBadge>
      ),
    },
    {
      id: "requester",
      accessorFn: (row) =>
        row["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
        row["ชื่อผู้ขอ (ภาษาไทย)"] ||
        "Unknown Requester",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Requester" />
      ),
      cell: ({ row }) => {
        const r = row.original;
        const primaryName =
          r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
          r["ชื่อผู้ขอ (ภาษาไทย)"] ||
          "Unknown Requester";
        const secondaryName =
          r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] && r["ชื่อผู้ขอ (ภาษาไทย)"]
            ? r["ชื่อผู้ขอ (ภาษาไทย)"]
            : null;
        return (
          <div className="whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-foreground">
                {primaryName}
              </span>
              {(r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]) && (
                <StatusBadge
                  tone="neutral"
                  title={`Submitted by: ${
                    r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                    r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]
                  }${
                    r["รหัสพนักงานผู้เขียน"]
                      ? ` (#${r["รหัสพนักงานผู้เขียน"]})`
                      : ""
                  }`}
                  className="px-1.5 py-0 text-[10px]"
                >
                  ขอแทน
                </StatusBadge>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
              {secondaryName && <span>{secondaryName}</span>}
              {secondaryName && r["ตำแหน่ง"] && <span>•</span>}
              {r["ตำแหน่ง"] && <span>{r["ตำแหน่ง"]}</span>}
            </div>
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
        const hospitalsList =
          r.hospitals && r.hospitals.length > 0
            ? r.hospitals.map((h) => h.name_th || h.code).filter(Boolean)
            : r["โรงพยาบาล"]
              ? r["โรงพยาบาล"]
                  .split(",")
                  .map((h) => h.trim())
                  .filter(Boolean)
              : [];
        return hospitalsList.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 max-w-[220px]">
            {hospitalsList.map((hosp, hIdx) => (
              <StatusBadge
                key={`${hosp}-${hIdx}`}
                tone="neutral"
                className="px-1.5 py-0 text-[10px] whitespace-nowrap"
              >
                {hosp}
              </StatusBadge>
            ))}
          </div>
        ) : (
          <span className="text-muted-foreground text-[11px]">-</span>
        );
      },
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
      id: "assignees",
      enableSorting: false,
      header: "Assignees",
      cell: ({ row }) => {
        const assignees = row.original.assignees || [];
        if (assignees.length === 0) {
          return (
            <span className="text-[11px] text-muted-foreground">
              Unassigned
            </span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1">
            {assignees.map((asg) => (
              <StatusBadge
                key={asg.user_id}
                tone="neutral"
                title={asg.full_name || asg.username}
                className="font-mono text-[10px]"
              >
                {asg.username}
              </StatusBadge>
            ))}
          </div>
        );
      },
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
        const r = row.original;
        const isCompleted = r.status === "completed";
        return (
          <div onClick={(e) => e.stopPropagation()}>
            {canEdit ? (
              <button
                type="button"
                onClick={() =>
                  onRequestStatusChange
                    ? onRequestStatusChange(r)
                    : onToggleStatus(r["Ref No"])
                }
                title={
                  isCompleted
                    ? "Click to reopen as Pending"
                    : "Click to mark as Provisioned"
                }
                aria-label={
                  isCompleted
                    ? `Status Provisioned for ${r["Ref No"]}, click to reopen`
                    : `Status Pending for ${r["Ref No"]}, click to confirm completion`
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isCompleted
                    ? "border-done/30 bg-done-surface text-done hover:bg-done/15"
                    : "border-pending/40 bg-pending-surface text-pending hover:bg-pending/15"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isCompleted ? "bg-done" : "bg-pending"
                  }`}
                />
                <span>{isCompleted ? "Provisioned" : "Pending"}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isCompleted ? "bg-done" : "bg-pending"
                  }`}
                />
                <span className={isCompleted ? "text-done" : "text-pending"}>
                  {isCompleted ? "Provisioned" : "Pending"}
                </span>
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
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: "Actions",
      meta: {
        headerClassName: "text-right",
        cellClassName: "text-right whitespace-nowrap",
      },
      cell: ({ row }) => {
        const r = row.original;
        const viewHref = getViewHref
          ? getViewHref(r["Ref No"])
          : `/requests/${encodeURIComponent(r["Ref No"])}`;
        return (
          <div onClick={(e) => e.stopPropagation()} className="inline-block">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Actions for ${r["Ref No"]}`}
                title="Actions"
                className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MoreVertical className="w-4 h-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                aria-label={`Row actions for ${r["Ref No"]}`}
              >
                <DropdownMenuItem
                  render={<Link href={viewHref} className="w-full" />}
                >
                  <ExternalLink className="w-3.5 h-3.5 text-primary" />
                  <span>Open workspace</span>
                </DropdownMenuItem>
                {isAdmin && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => onDeleteRecord(r["Ref No"])}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete request</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];
}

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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  CheckCircle2,
  Clock,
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
        <Badge variant="outline" className="whitespace-nowrap">
          {row.original["ประเภทการขอ"]}
        </Badge>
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
              <span className="font-medium text-foreground">{primaryName}</span>
              {(r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]) && (
                <Badge
                  variant="secondary"
                  title={`Submitted by: ${
                    r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                    r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]
                  }${
                    r["รหัสพนักงานผู้เขียน"]
                      ? ` (#${r["รหัสพนักงานผู้เขียน"]})`
                      : ""
                  }`}
                >
                  ขอแทน
                </Badge>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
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
          <div className="flex max-w-[220px] flex-wrap items-center gap-1">
            {hospitalsList.map((hosp, hIdx) => (
              <Badge
                key={`${hosp}-${hIdx}`}
                variant="outline"
                className="whitespace-nowrap"
              >
                {hosp}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">-</span>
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
        const hasWebApp = r["External Web App"]?.trim().toUpperCase() === "Y";
        const hasVpn = r["VPN (เฉพาะรังสีแพทย์)"]?.trim().toUpperCase() === "Y";

        return (
          <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
            {hasAd && (
              <Badge
                variant="secondary"
                className="font-mono"
                title="Active Directory Domain Account"
              >
                <Server data-icon="inline-start" />
                AD
              </Badge>
            )}
            {hasEmail && (
              <Badge
                variant="secondary"
                className="font-mono"
                title="Exchange Online / O365 Mailbox"
              >
                <Mail data-icon="inline-start" />
                Mailbox
              </Badge>
            )}
            {hasInternet && (
              <Badge
                variant="outline"
                className="font-mono"
                title="Internet Access"
              >
                <Wifi data-icon="inline-start" />
                Net
              </Badge>
            )}
            {hasWebApp && (
              <Badge
                variant="outline"
                className="font-mono"
                title="External Web App"
              >
                <Globe data-icon="inline-start" />
                Web
              </Badge>
            )}
            {hasVpn && (
              <Badge
                variant="outline"
                className="font-mono"
                title="Radiology VPN"
              >
                <Shield data-icon="inline-start" />
                VPN
              </Badge>
            )}
            {!hasAd && !hasEmail && !hasInternet && !hasWebApp && !hasVpn && (
              <span className="text-xs text-muted-foreground">-</span>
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
            <span className="text-xs text-muted-foreground">Unassigned</span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1">
            {assignees.map((asg) => (
              <Badge
                key={asg.user_id}
                variant="outline"
                title={asg.full_name || asg.username}
                className="font-mono"
              >
                {asg.username}
              </Badge>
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
          <div onClick={(e) => e.stopPropagation()} className="inline-flex">
            {canEdit ? (
              <Badge
                variant={isCompleted ? "secondary" : "outline"}
                className="cursor-pointer hover:bg-muted"
                render={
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
                  />
                }
              >
                {isCompleted ? (
                  <CheckCircle2 data-icon="inline-start" />
                ) : (
                  <Clock data-icon="inline-start" />
                )}
                <span>{isCompleted ? "Provisioned" : "Pending"}</span>
              </Badge>
            ) : (
              <Badge variant={isCompleted ? "secondary" : "outline"}>
                {isCompleted ? "Provisioned" : "Pending"}
              </Badge>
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
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Actions for ${r["Ref No"]}`}
                    title="Actions"
                  />
                }
              >
                <MoreVertical />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                aria-label={`Row actions for ${r["Ref No"]}`}
              >
                <DropdownMenuItem
                  render={<Link href={viewHref} className="w-full" />}
                >
                  <ExternalLink />
                  <span>Open workspace</span>
                </DropdownMenuItem>
                {isAdmin && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => onDeleteRecord(r["Ref No"])}
                  >
                    <Trash2 />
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

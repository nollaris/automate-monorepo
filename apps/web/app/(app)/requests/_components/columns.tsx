"use client";

import React from "react";
import type { RequestRecord } from "@/types";
import { formatThaiDateTime } from "@/lib/date";
import { Badge } from "@repo/ui/components/badge";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import {
  CheckCircle2,
  Globe,
  Mail,
  Server,
  Shield,
  Wifi,
} from "lucide-react";

export const REQUEST_COLUMN_LABELS: Record<string, string> = {
  "Ref No": "Request No.",
  ประเภทการขอ: "Type",
  requester: "Requester",
  hospital: "Hospital",
  scope: "Scope",
  assignees: "Assignees",
  status: "Status",
  created_at: "Logged At",
};

interface GetRequestColumnsOptions {
  canEdit: boolean;
  onToggleStatus: (refNo: string) => void;
  onRequestStatusChange?: (record: RequestRecord) => void;
}

export function getRequestColumns({
  canEdit,
  onToggleStatus,
  onRequestStatusChange,
}: GetRequestColumnsOptions): ColumnDef<RequestRecord>[] {
  return [
    {
      accessorKey: "Ref No",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Request No." />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap group-hover:text-primary transition-colors">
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
        <span className="inline-flex items-center rounded-md border border-border/70 bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground whitespace-nowrap">
          {row.original["ประเภทการขอ"] || "-"}
        </span>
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
        const employeeId = r["รหัสพนักงานผู้ขอ"];
        const roleOrDept = r["ตำแหน่ง"] || r["แผนก"];
        const hasProxy = Boolean(
          r["ชื่อผู้เขียน (ภาษาไทย)"] || r["ชื่อผู้เขียน (ภาษาอังกฤษ)"],
        );

        return (
          <div className="min-w-44 max-w-68 py-0.5">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-foreground truncate">
                {primaryName}
              </span>
              {employeeId && (
                <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                  #{employeeId}
                </span>
              )}
              {hasProxy && (
                <Badge
                  variant="secondary"
                  className="h-4 px-1.5 text-[10px] shrink-0"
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
            {(secondaryName || roleOrDept) && (
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground truncate">
                {secondaryName && (
                  <span className="truncate">{secondaryName}</span>
                )}
                {secondaryName && roleOrDept && (
                  <span className="text-border shrink-0">/</span>
                )}
                {roleOrDept && <span className="truncate">{roleOrDept}</span>}
              </div>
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
        const hospitalsList =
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

        if (hospitalsList.length === 0) {
          return <span className="text-xs text-muted-foreground">-</span>;
        }

        if (hospitalsList.length === 1) {
          const h = hospitalsList[0]!;
          return (
            <div className="flex items-center gap-1.5 max-w-44" title={h.name}>
              {h.code !== h.name && (
                <span className="font-mono text-[11px] font-semibold text-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
                  {h.code}
                </span>
              )}
              <span className="text-xs text-muted-foreground truncate">
                {h.name}
              </span>
            </div>
          );
        }

        return (
          <div className="flex max-w-44 flex-wrap items-center gap-1">
            {hospitalsList.map((hosp, hIdx) => (
              <span
                key={`${hosp.code}-${hIdx}`}
                title={hosp.name}
                className="font-mono text-[11px] font-medium text-foreground bg-muted/70 border border-border/60 px-1.5 py-0.5 rounded whitespace-nowrap"
              >
                {hosp.code}
              </span>
            ))}
          </div>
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
              <span
                className="inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/8 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground"
                title="Active Directory Domain Account"
              >
                <Server className="size-3 text-primary" />
                AD
              </span>
            )}
            {hasEmail && (
              <span
                className="inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/8 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground"
                title="Exchange Online / O365 Mailbox"
              >
                <Mail className="size-3 text-primary" />
                Mailbox
              </span>
            )}
            {hasInternet && (
              <span
                className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                title="Internet Access"
              >
                <Wifi className="size-3" />
                Net
              </span>
            )}
            {hasWebApp && (
              <span
                className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                title="External Web App"
              >
                <Globe className="size-3" />
                Web
              </span>
            )}
            {hasVpn && (
              <span
                className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                title="Radiology VPN"
              >
                <Shield className="size-3" />
                VPN
              </span>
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
            <span className="text-xs text-muted-foreground/70">Unassigned</span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1">
            {assignees.map((asg) => (
              <span
                key={asg.user_id}
                title={asg.full_name || asg.username}
                className="inline-flex items-center rounded-md border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] text-foreground"
              >
                @{asg.username}
              </span>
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
        const pillClasses = isCompleted
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400";

        return (
          <div onClick={(e) => e.stopPropagation()} className="inline-flex">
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
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors cursor-pointer hover:brightness-95 dark:hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${pillClasses}`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <span
                    className="size-1.5 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                )}
                <span>{isCompleted ? "Provisioned" : "Pending"}</span>
              </button>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${pillClasses}`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <span
                    className="size-1.5 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                )}
                <span>{isCompleted ? "Provisioned" : "Pending"}</span>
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
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground whitespace-nowrap">
          {formatThaiDateTime(row.original.created_at)}
        </span>
      ),
    },
  ];
}

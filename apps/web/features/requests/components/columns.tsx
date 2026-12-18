"use client";

import React from "react";
import type { RequestRecord } from "@/types/domain";
import { formatThaiDateTime } from "@/lib/date";
import { Badge } from "@repo/ui/components/badge";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { ScopeBadgesList } from "@/components/scope-badges";
import { CheckCircle2, Clock } from "lucide-react";

export const REQUEST_COLUMN_LABELS: Record<string, string> = {
  "Ref No": "เลขที่คำขอ",
  ประเภทการขอ: "ประเภท",
  requester: "ผู้ขอ",
  hospital: "โรงพยาบาล",
  scope: "สิทธิ์ที่ขอ",
  assignees: "ผู้รับผิดชอบ",
  status: "สถานะ",
  completed_by_username: "ปิดงานโดย",
  completed_at: "วันที่ปิดงาน",
  created_at: "วันที่สร้าง",
};

interface GetRequestColumnsOptions {
  canEdit: boolean;
  canReopen?: boolean;
  mode?: "pending" | "history";
  onToggleStatus: (refNo: string) => void;
  onRequestStatusChange?: (record: RequestRecord) => void;
}

export function getRequestColumns({
  canEdit,
  canReopen = false,
  mode = "pending",
  onToggleStatus,
  onRequestStatusChange,
}: GetRequestColumnsOptions): ColumnDef<RequestRecord>[] {
  return [
    {
      accessorKey: "Ref No",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="เลขที่คำขอ" />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap group-hover:text-primary transition-colors">
          {row.original["Ref No"]}
        </span>
      ),
    },
    {
      accessorKey: "ประเภทการขอ",
      enableSorting: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ประเภท" />
      ),
      cell: ({ row }) => (
        <Badge variant="secondary">{row.original["ประเภทการขอ"] || "-"}</Badge>
      ),
    },
    {
      id: "requester",
      enableSorting: false,
      accessorFn: (row) => row["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ผู้ขอ" />
      ),
      cell: ({ row }) => {
        const englishName = row.original["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-";
        return (
          <div className="min-w-44 max-w-68 py-0.5">
            <span className="font-medium text-foreground truncate block">
              {englishName}
            </span>
          </div>
        );
      },
    },
    {
      id: "hospital",
      enableSorting: false,
      header: "โรงพยาบาล",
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

        return (
          <div className="flex max-w-44 flex-wrap items-center gap-1">
            {hospitalsList.map((hosp, hIdx) => (
              <Badge
                key={`${hosp.code}-${hIdx}`}
                variant="outline"
                title={hosp.name}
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
      header: "สิทธิ์ที่ขอ",
      cell: ({ row }) => <ScopeBadgesList record={row.original} />,
    },
    {
      id: "assignees",
      enableSorting: false,
      header: "ผู้รับผิดชอบ",
      cell: ({ row }) => {
        const assignees = row.original.assignees || [];
        if (assignees.length === 0) {
          return (
            <span className="text-xs text-muted-foreground/70">
              ยังไม่มอบหมาย
            </span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1">
            {assignees.map((asg) => (
              <Badge
                key={asg.user_id}
                variant="outline"
                title={asg.full_name || asg.username}
              >
                @{asg.username}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      enableSorting: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="สถานะ" />
      ),
      meta: {
        headerClassName: "text-center",
        cellClassName: "text-center whitespace-nowrap",
      },
      cell: ({ row }) => {
        const r = row.original;
        const isCompleted = r.status === "completed";
        const statusColorClass = isCompleted
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400";
        const content = (
          <>
            {isCompleted ? (
              <CheckCircle2 data-icon="inline-start" />
            ) : (
              <Clock data-icon="inline-start" />
            )}
            {isCompleted ? "เสร็จสิ้น" : "รอดำเนินการ"}
          </>
        );

        return (
          <div onClick={(e) => e.stopPropagation()} className="inline-flex">
            {canEdit && (!isCompleted || canReopen) ? (
              <Badge
                variant="outline"
                className={`cursor-pointer ${statusColorClass}`}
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
                        ? "คลิกเพื่อเปิดคำขอกลับมารอดำเนินการ"
                        : "คลิกเพื่อยืนยันดำเนินการเสร็จสิ้น"
                    }
                    aria-label={
                      isCompleted
                        ? `สถานะเสร็จสิ้นสำหรับ ${r["Ref No"]} คลิกเพื่อเปิดใหม่`
                        : `สถานะรอดำเนินการสำหรับ ${r["Ref No"]} คลิกเพื่อยืนยันเสร็จสิ้น`
                    }
                  />
                }
              >
                {content}
              </Badge>
            ) : (
              <Badge variant="outline" className={statusColorClass}>
                {content}
              </Badge>
            )}
          </div>
        );
      },
    },
    ...(mode === "history"
      ? ([
          {
            accessorKey: "completed_by_username",
            enableSorting: false,
            header: "ปิดงานโดย",
            cell: ({ row }) => {
              const closedBy = row.original.completed_by_username;
              if (!closedBy) {
                return <span className="text-xs text-muted-foreground">-</span>;
              }
              return <Badge variant="outline">@{closedBy}</Badge>;
            },
          },
          {
            accessorKey: "completed_at",
            enableSorting: false,
            header: "วันที่ปิดงาน",
            cell: ({ row }) => (
              <span className="font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                {formatThaiDateTime(row.original.completed_at)}
              </span>
            ),
          },
        ] satisfies ColumnDef<RequestRecord>[])
      : []),
    {
      accessorKey: "created_at",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="วันที่สร้าง" />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs tabular-nums text-muted-foreground whitespace-nowrap">
          {formatThaiDateTime(row.original.created_at)}
        </span>
      ),
    },
  ];
}

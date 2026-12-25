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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { ScopeBadgesList } from "@/components/scope-badges";
import {
  CheckCircle2,
  Eye,
  MoreVertical,
  RotateCcw,
  Trash2,
} from "lucide-react";

export const REQUEST_COLUMN_LABELS: Record<string, string> = {
  "Ref No": "เลขที่คำขอ",
  ประเภทการขอ: "ประเภท",
  requester: "ผู้ขอ",
  hospital: "โรงพยาบาล",
  scope: "สิทธิ์ที่ขอ",
  assignees: "ผู้รับผิดชอบ",
  completed_by_username: "ปิดงานโดย",
  completed_at: "วันที่ปิดงาน",
  created_at: "วันที่สร้าง",
  actions: "จัดการ",
};

interface GetRequestColumnsOptions {
  canEdit: boolean;
  canReopen?: boolean;
  isAdmin?: boolean;
  mode?: "pending" | "history";
  onToggleStatus: (refNo: string) => void;
  onRequestStatusChange?: (record: RequestRecord) => void;
  onOpenView?: (record: RequestRecord) => void;
  onDeleteRecord?: (refNo: string) => void;
  getViewHref?: (identifier: string | number) => string;
  onBeforeNavigate?: () => void;
}

export function getRequestColumns({
  canEdit,
  canReopen = false,
  isAdmin = false,
  mode = "pending",
  onToggleStatus,
  onRequestStatusChange,
  onOpenView,
  onDeleteRecord,
  getViewHref,
  onBeforeNavigate,
}: GetRequestColumnsOptions): ColumnDef<RequestRecord>[] {
  return [
    {
      accessorKey: "Ref No",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="เลขที่คำขอ" />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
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
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: "จัดการ",
      meta: {
        headerClassName: "w-16 text-right",
        cellClassName: "text-right whitespace-nowrap",
      },
      cell: ({ row }) => {
        const record = row.original;
        const refNo = record["Ref No"];
        const targetKey = record.id ?? refNo;
        const viewHref =
          getViewHref && targetKey !== undefined && targetKey !== ""
            ? getViewHref(targetKey)
            : null;
        const canComplete = mode === "pending" && canEdit;
        const canReopenRecord = mode === "history" && canReopen;
        const canChangeStatus = canComplete || canReopenRecord;
        const canDelete = Boolean(isAdmin && onDeleteRecord && refNo);
        const actionCount =
          1 + (canChangeStatus ? 1 : 0) + (canDelete ? 1 : 0);

        const handleStatusAction = () => {
          if (onRequestStatusChange) {
            onRequestStatusChange(record);
          } else if (refNo) {
            onToggleStatus(refNo);
          }
        };

        if (actionCount === 1) {
          if (viewHref) {
            return (
              <Button
                variant="ghost"
                size="icon-sm"
                nativeButton={false}
                render={<Link href={viewHref} onClick={onBeforeNavigate} />}
                aria-label={`ดูรายละเอียดคำขอ ${refNo}`}
                title="ดูรายละเอียด"
              >
                <Eye />
              </Button>
            );
          }
          return (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onOpenView?.(record)}
              aria-label={`ดูรายละเอียดคำขอ ${refNo}`}
              title="ดูรายละเอียด"
            >
              <Eye />
            </Button>
          );
        }

        return (
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`จัดการคำขอ ${refNo}`}
                  />
                }
              >
                <MoreVertical />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {viewHref ? (
                  <DropdownMenuItem
                    render={
                      <Link
                        href={viewHref}
                        onClick={onBeforeNavigate}
                        className="w-full"
                      />
                    }
                  >
                    <Eye />
                    <span>ดูรายละเอียด</span>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => onOpenView?.(record)}>
                    <Eye />
                    <span>ดูรายละเอียด</span>
                  </DropdownMenuItem>
                )}
                {canComplete && (
                  <DropdownMenuItem onClick={handleStatusAction}>
                    <CheckCircle2 />
                    <span>ปิดงาน / เสร็จสิ้น</span>
                  </DropdownMenuItem>
                )}
                {canReopenRecord && (
                  <DropdownMenuItem onClick={handleStatusAction}>
                    <RotateCcw />
                    <span>เปิดงานอีกครั้ง</span>
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => onDeleteRecord?.(refNo)}
                    >
                      <Trash2 />
                      <span>ลบคำขอ</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];
}

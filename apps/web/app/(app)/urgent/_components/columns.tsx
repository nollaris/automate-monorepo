"use client";

import React from "react";
import type {
  UrgentMatchStatus,
  UrgentRequestItem,
  UrgentStatus,
} from "@/lib/api/urgent";
import { formatThaiDateTime } from "@/lib/date";
import { ENTITLEMENT_SCOPES } from "@/components/scope-badges";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import type { ColumnDef } from "@repo/ui/components/data-table";
import { Link2, Trash2 } from "lucide-react";

export const URGENT_STATUS_LABEL: Record<UrgentStatus, string> = {
  pending: "รอดำเนินการ",
  in_progress: "กำลังดำเนินการ",
  completed: "เสร็จสิ้น",
  cancelled: "ยกเลิก",
};

export const URGENT_MATCH_LABEL: Record<UrgentMatchStatus, string> = {
  unmatched: "ยังไม่จับคู่",
  needs_review: "รอตรวจสอบจับคู่",
  matched: "จับคู่แล้ว",
};

export const URGENT_COLUMN_LABELS: Record<string, string> = {
  urgent_code: "รหัสงาน",
  requester: "ผู้ขอ",
  req_type: "ประเภท",
  hospital: "โรงพยาบาล",
  accounts: "สิทธิ์ที่ขอ",
  status: "สถานะ",
  assignees: "ผู้รับผิดชอบ",
  created_at: "วันที่สร้าง",
  actions: "จัดการ",
};

const SCOPE_BY_CODE = new Map(
  ENTITLEMENT_SCOPES.map((scope) => [scope.id.toLowerCase(), scope]),
);

interface GetUrgentColumnsOptions {
  isAdmin: boolean;
  deletingId?: number | null;
  onDeleteClick?: (item: UrgentRequestItem) => void;
}

export function getUrgentColumns({
  isAdmin,
  deletingId = null,
  onDeleteClick,
}: GetUrgentColumnsOptions): ColumnDef<UrgentRequestItem>[] {
  return [
    {
      accessorKey: "urgent_code",
      enableHiding: false,
      header: "รหัสงาน",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="space-y-1 whitespace-nowrap">
            <span className="block font-mono text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
              {item.urgent_code}
            </span>
            {item.request_id && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {item.request_id}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "requester",
      accessorFn: (row) => row.name_th || row.name_en || row.employee_id || "-",
      header: "ผู้ขอ",
      cell: ({ row }) => {
        const item = row.original;
        const primaryName = item.name_th || item.name_en || "-";
        return (
          <div className="min-w-44 max-w-68 py-0.5">
            <span className="block truncate font-medium text-foreground">
              {primaryName}
            </span>
            {(item.name_th && item.name_en) || item.employee_id ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                {item.name_th && item.name_en && (
                  <span className="truncate">{item.name_en}</span>
                )}
                {item.employee_id && (
                  <span className="font-mono">{item.employee_id}</span>
                )}
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: "req_type",
      header: "ประเภท",
      cell: ({ row }) => (
        <Badge variant="secondary">{row.original.req_type || "-"}</Badge>
      ),
    },
    {
      id: "hospital",
      accessorFn: (row) => row.hospitals.map((h) => h.code).join(", "),
      header: "โรงพยาบาล",
      cell: ({ row }) => {
        const hospitals = row.original.hospitals;
        if (hospitals.length === 0) {
          return <span className="text-xs text-muted-foreground">-</span>;
        }
        return (
          <div className="flex max-w-44 flex-wrap items-center gap-1">
            {hospitals.map((h) => (
              <Badge key={h.id} variant="outline" title={h.name_th || h.code}>
                {h.code}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      id: "accounts",
      accessorFn: (row) => row.accounts.map((a) => a.code).join(", "),
      header: "สิทธิ์ที่ขอ",
      cell: ({ row }) => {
        const accounts = row.original.accounts;
        if (accounts.length === 0) {
          return <span className="text-xs text-muted-foreground">-</span>;
        }
        return (
          <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
            {accounts.map((acc) => {
              const scope = SCOPE_BY_CODE.get(acc.code.toLowerCase());
              if (!scope) {
                return (
                  <Badge
                    key={acc.code}
                    variant="outline"
                    title={acc.name_th || acc.code}
                  >
                    {acc.code}
                  </Badge>
                );
              }
              const Icon = scope.Icon;
              return (
                <Badge
                  key={acc.code}
                  variant="outline"
                  title={acc.name_th || scope.title}
                  className={scope.badgeClass}
                >
                  <Icon data-icon="inline-start" className={scope.iconClass} />
                  {scope.shortLabel}
                </Badge>
              );
            })}
          </div>
        );
      },
    },
    {
      id: "status",
      accessorFn: (row) => row.status,
      header: "สถานะ",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant={
                item.status === "completed"
                  ? "default"
                  : item.status === "cancelled"
                    ? "secondary"
                    : "outline"
              }
            >
              {URGENT_STATUS_LABEL[item.status]}
            </Badge>
            {item.match_status === "matched" && (
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                <Link2 data-icon="inline-start" className="size-3" />
                {URGENT_MATCH_LABEL[item.match_status]}
              </Badge>
            )}
            {item.matched_request?.status === "completed" &&
              item.status !== "completed" && (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  ดำเนินการใน Portal แล้ว
                </Badge>
              )}
            {item.match_status === "needs_review" && (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              >
                {URGENT_MATCH_LABEL[item.match_status]}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "assignees",
      accessorFn: (row) => row.assignees.map((a) => a.username).join(", "),
      header: "ผู้รับผิดชอบ",
      cell: ({ row }) => {
        const assignees = row.original.assignees;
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
                key={asg.id}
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
      accessorKey: "created_at",
      header: "วันที่สร้าง",
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
          {formatThaiDateTime(row.original.created_at)}
        </span>
      ),
    },
    ...(isAdmin
      ? ([
          {
            id: "actions",
            enableHiding: false,
            header: "จัดการ",
            meta: {
              headerClassName: "text-right",
              cellClassName: "text-right",
            },
            cell: ({ row }) => {
              const item = row.original;
              return (
                <div onClick={(e) => e.stopPropagation()}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`ลบรายการ ${item.urgent_code}`}
                    title={`ลบรายการ ${item.urgent_code}`}
                    disabled={deletingId === item.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteClick?.(item);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              );
            },
          },
        ] satisfies ColumnDef<UrgentRequestItem>[])
      : []),
  ];
}

"use client";

import React from "react";
import Link from "next/link";
import type { HospitalSite } from "@/lib/api/hospitals";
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
import { Switch } from "@repo/ui/components/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip";
import { Eye, MoreVertical, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { formatThaiDateTime } from "../_lib/hospital-meta";
import { getRefPatternRuleType } from "../_lib/hospital-patterns";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalStatusIndicator } from "./hospital-status-indicator";

export const HOSPITAL_COLUMN_LABELS: Record<string, string> = {
  index: "#",
  id: "ID",
  code: "รหัส",
  name_th: "ชื่อโรงพยาบาล",
  hospital_group: "กลุ่ม",
  name_patterns: "ชื่อเรียกอื่น",
  ref_no_patterns: "รูปแบบ Ref No",
  request_count: "คำขอ",
  user_count: "ผู้ใช้งาน",
  created_at: "สร้างเมื่อ",
  updated_at: "อัปเดตล่าสุด",
  is_active: "สถานะ",
  actions: "จัดการ",
};

function PatternListCell({
  patterns,
  mono = false,
  showRuleType = false,
  onEdit,
}: {
  patterns?: string[];
  mono?: boolean;
  showRuleType?: boolean;
  onEdit?: () => void;
}) {
  const list = patterns || [];
  if (list.length === 0) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEdit?.();
        }}
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Plus className="size-3" />
        <span>เพิ่ม</span>
      </button>
    );
  }

  const visible = list.slice(0, 2);
  const overflow = list.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((pat) => {
        const ruleType = showRuleType ? getRefPatternRuleType(pat) : null;
        return (
          <Badge
            key={pat}
            variant="secondary"
            className={mono ? "gap-1 font-mono text-[11px]" : "text-[11px]"}
          >
            {ruleType && (
              <span
                className={
                  ruleType === "regex"
                    ? "rounded border border-status-pending-border bg-status-pending-soft px-1 font-sans text-[10px] font-medium text-status-pending"
                    : "rounded border border-status-active-border bg-status-active-soft px-1 font-sans text-[10px] font-medium text-status-active"
                }
              >
                {ruleType === "regex" ? "Regex" : "Prefix"}
              </span>
            )}
            <span className="max-w-28 truncate">{pat}</span>
          </Badge>
        );
      })}
      {overflow > 0 && (
        <Tooltip>
          <TooltipTrigger
            render={
              <span
                className="inline-flex cursor-default"
                onClick={(e) => e.stopPropagation()}
              />
            }
          >
            <Badge variant="outline" className="font-mono text-[11px]">
              +{overflow}
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="flex flex-wrap gap-1 py-2">
            {list.map((pat) => (
              <span
                key={pat}
                className={
                  mono
                    ? "rounded bg-background/15 px-1.5 py-0.5 font-mono text-[11px]"
                    : "rounded bg-background/15 px-1.5 py-0.5 text-[11px]"
                }
              >
                {pat}
              </span>
            ))}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

interface GetHospitalColumnsOptions {
  togglingId: number | null;
  onToggleActive: (hospital: HospitalSite, nextActive: boolean) => void;
  onViewDetail: (hospital: HospitalSite) => void;
  onBeforeNavigateEdit: () => void;
  onDelete: (hospital: HospitalSite) => void;
}

export function getHospitalColumns({
  togglingId,
  onToggleActive,
  onViewDetail,
  onBeforeNavigateEdit,
  onDelete,
}: GetHospitalColumnsOptions): ColumnDef<HospitalSite>[] {
  return [
    {
      id: "index",
      enableSorting: false,
      enableHiding: false,
      header: "#",
      meta: {
        headerClassName: "w-10 text-right font-mono",
        cellClassName:
          "text-right font-mono text-xs text-muted-foreground tabular-nums",
      },
      cell: ({ row }) => row.index + 1,
    },
    {
      accessorKey: "id",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ID" />
      ),
      meta: {
        headerClassName: "w-16 text-right",
        cellClassName:
          "text-right font-mono text-xs text-muted-foreground tabular-nums",
      },
      cell: ({ row }) => `#${row.original.id}`,
    },
    {
      accessorKey: "code",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="รหัส" />
      ),
      cell: ({ row }) => (
        <Link
          href={`/hospitals/${row.original.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onBeforeNavigateEdit();
          }}
          className="inline-flex"
        >
          <Badge
            variant="outline"
            className="font-mono font-semibold transition-colors hover:border-primary/50 hover:text-primary"
          >
            {row.original.code}
          </Badge>
        </Link>
      ),
    },
    {
      accessorKey: "name_th",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ชื่อโรงพยาบาล" />
      ),
      cell: ({ row }) => (
        <div className="min-w-44">
          <div className="text-sm font-medium text-foreground">
            {row.original.name_th}
          </div>
          {row.original.name_en && (
            <div className="text-xs text-muted-foreground">
              {row.original.name_en}
            </div>
          )}
        </div>
      ),
    },
    {
      accessorKey: "hospital_group",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="กลุ่ม" />
      ),
      filterFn: (row, id, value) => row.getValue(id) === value,
      cell: ({ row }) => (
        <HospitalGroupBadge group={row.original.hospital_group} />
      ),
    },
    {
      accessorKey: "name_patterns",
      enableSorting: false,
      header: "ชื่อเรียกอื่น",
      cell: ({ row }) => (
        <PatternListCell
          patterns={row.original.name_patterns}
          onEdit={() => onViewDetail(row.original)}
        />
      ),
    },
    {
      accessorKey: "ref_no_patterns",
      enableSorting: false,
      header: "รูปแบบ Ref No",
      cell: ({ row }) => (
        <PatternListCell
          patterns={row.original.ref_no_patterns}
          mono
          showRuleType
          onEdit={() => onViewDetail(row.original)}
        />
      ),
    },
    {
      accessorKey: "request_count",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="คำขอ" />
      ),
      meta: {
        headerClassName: "text-right",
        cellClassName: "text-right font-mono text-xs tabular-nums",
      },
      cell: ({ row }) => row.original.request_count.toLocaleString("th-TH"),
    },
    {
      accessorKey: "user_count",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ผู้ใช้งาน" />
      ),
      meta: {
        headerClassName: "text-right",
        cellClassName:
          "text-right font-mono text-xs text-muted-foreground tabular-nums",
      },
      cell: ({ row }) => (row.original.user_count ?? 0).toLocaleString("th-TH"),
    },
    {
      accessorKey: "created_at",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="สร้างเมื่อ" />
      ),
      meta: {
        cellClassName: "text-xs text-muted-foreground whitespace-nowrap",
      },
      cell: ({ row }) => formatThaiDateTime(row.original.created_at),
    },
    {
      accessorKey: "updated_at",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="อัปเดตล่าสุด" />
      ),
      meta: {
        cellClassName: "text-xs text-muted-foreground whitespace-nowrap",
      },
      cell: ({ row }) => formatThaiDateTime(row.original.updated_at),
    },
    {
      accessorKey: "is_active",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="สถานะ" />
      ),
      filterFn: (row, id, value) => {
        const active = Boolean(row.getValue(id));
        if (value === "active") return active;
        if (value === "inactive") return !active;
        return true;
      },
      cell: ({ row }) => {
        const hospital = row.original;
        const isToggling = togglingId === hospital.id;
        return (
          <div
            className="flex items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <Switch
              size="sm"
              checked={hospital.is_active}
              disabled={isToggling}
              aria-label={`สลับสถานะไซต์ ${hospital.code}`}
              onCheckedChange={(checked) => onToggleActive(hospital, checked)}
            />
            <HospitalStatusIndicator
              isActive={hospital.is_active}
              className="hidden xl:inline-flex"
            />
          </div>
        );
      },
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">จัดการ</span>,
      meta: {
        headerClassName: "w-12 text-right",
        cellClassName: "text-right",
      },
      cell: ({ row }) => {
        const hospital = row.original;
        return (
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`จัดการไซต์ ${hospital.code}`}
                  />
                }
              >
                <MoreVertical />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onViewDetail(hospital)}>
                  <Tags data-icon="inline-start" />
                  แก้ไขรูปแบบ
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onViewDetail(hospital)}>
                  <Eye data-icon="inline-start" />
                  ดูรายละเอียด
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={
                    <Link
                      href={`/hospitals/${hospital.id}`}
                      onClick={onBeforeNavigateEdit}
                    />
                  }
                >
                  <Pencil data-icon="inline-start" />
                  แก้ไขข้อมูล
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => onDelete(hospital)}
                >
                  <Trash2 data-icon="inline-start" />
                  ลบโรงพยาบาล
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];
}

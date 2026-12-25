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
import { Eye, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { formatThaiDateTime } from "../_lib/hospital-meta";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalStatusIndicator } from "./hospital-status-indicator";

export const HOSPITAL_COLUMN_LABELS: Record<string, string> = {
  index: "#",
  code: "รหัส",
  name_th: "ชื่อโรงพยาบาล",
  hospital_group: "กลุ่ม",
  name_patterns: "ชื่อเรียกอื่น",
  ref_no_patterns: "รูปแบบ Ref No",
  request_count: "คำขอ",
  user_count: "ผู้ใช้งาน",
  updated_at: "อัปเดตล่าสุด",
  is_active: "สถานะ",
  actions: "จัดการ",
};

function PatternListCell({
  patterns,
  mono = false,
}: {
  patterns?: string[];
  mono?: boolean;
}) {
  const list = patterns || [];
  if (list.length === 0) {
    return <span className="text-xs text-muted-foreground">-</span>;
  }

  const visible = list.slice(0, 2);
  const overflow = list.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1" title={list.join(", ")}>
      {visible.map((pat) => (
        <Badge
          key={pat}
          variant="secondary"
          className={mono ? "font-mono text-[11px]" : "text-[11px]"}
        >
          {pat}
        </Badge>
      ))}
      {overflow > 0 && (
        <Badge variant="outline" className="font-mono text-[11px]">
          +{overflow}
        </Badge>
      )}
    </div>
  );
}

interface GetHospitalColumnsOptions {
  togglingId: number | null;
  onInspect: (hospital: HospitalSite) => void;
  onToggleActive: (hospital: HospitalSite, nextActive: boolean) => void;
  onBeforeNavigateEdit: () => void;
  onDelete: (hospital: HospitalSite) => void;
}

export function getHospitalColumns({
  togglingId,
  onInspect,
  onToggleActive,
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
        headerClassName: "w-12 text-right font-mono",
        cellClassName:
          "text-right font-mono text-xs text-muted-foreground tabular-nums",
      },
      cell: ({ row }) => row.index + 1,
    },
    {
      accessorKey: "code",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="รหัส" />
      ),
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono font-semibold">
          {row.original.code}
        </Badge>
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
        <PatternListCell patterns={row.original.name_patterns} />
      ),
    },
    {
      accessorKey: "ref_no_patterns",
      enableSorting: false,
      header: "รูปแบบ Ref No",
      cell: ({ row }) => (
        <PatternListCell patterns={row.original.ref_no_patterns} mono />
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
              className="hidden sm:inline-flex"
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
        headerClassName: "w-14 text-right",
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
                <DropdownMenuItem onClick={() => onInspect(hospital)}>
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

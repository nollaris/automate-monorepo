"use client";

import React from "react";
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
import { MoreVertical, Pencil, Trash2 } from "lucide-react";

export const HOSPITAL_COLUMN_LABELS: Record<string, string> = {
  index: "#",
  code: "รหัส",
  name_th: "ชื่อโรงพยาบาล",
  hospital_group: "กลุ่ม",
  name_patterns: "ชื่อเรียกอื่น",
  ref_no_patterns: "รูปแบบ Ref No",
  request_count: "คำขอ",
  is_active: "สถานะ",
  actions: "จัดการ",
};

export const GROUP_LABELS: Record<string, string> = {
  phyathai: "Phyathai",
  paolo: "Paolo",
  prasit: "Prasit",
  other: "อื่นๆ",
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
  onEdit: (hospital: HospitalSite) => void;
  onDelete: (hospital: HospitalSite) => void;
}

export function getHospitalColumns({
  onEdit,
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
        <Badge variant="secondary">
          {GROUP_LABELS[row.original.hospital_group] ??
            row.original.hospital_group}
        </Badge>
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
      cell: ({ row }) => row.original.request_count,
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
      cell: ({ row }) =>
        row.original.is_active ? (
          <Badge variant="default">ใช้งานอยู่</Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            ปิดใช้งาน
          </Badge>
        ),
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
              <DropdownMenuItem onClick={() => onEdit(hospital)}>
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
        );
      },
    },
  ];
}

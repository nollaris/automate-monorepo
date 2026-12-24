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
  code: "Code",
  name_th: "Hospital name",
  hospital_group: "Group",
  name_patterns: "Name aliases",
  ref_no_patterns: "Ref No patterns",
  request_count: "Requests",
  is_active: "Status",
  actions: "Actions",
};

const GROUP_LABELS: Record<string, string> = {
  phyathai: "Phyathai",
  paolo: "Paolo",
  prasit: "Prasit",
  other: "Other",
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
        <DataTableColumnHeader column={column} title="Code" />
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
        <DataTableColumnHeader column={column} title="Hospital name" />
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
        <DataTableColumnHeader column={column} title="Group" />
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
      header: "Name aliases",
      cell: ({ row }) => (
        <PatternListCell patterns={row.original.name_patterns} />
      ),
    },
    {
      accessorKey: "ref_no_patterns",
      enableSorting: false,
      header: "Ref No patterns",
      cell: ({ row }) => (
        <PatternListCell patterns={row.original.ref_no_patterns} mono />
      ),
    },
    {
      accessorKey: "request_count",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Requests" />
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
        <DataTableColumnHeader column={column} title="Status" />
      ),
      filterFn: (row, id, value) => {
        const active = Boolean(row.getValue(id));
        if (value === "active") return active;
        if (value === "inactive") return !active;
        return true;
      },
      cell: ({ row }) =>
        row.original.is_active ? (
          <Badge variant="default">Active</Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            Inactive
          </Badge>
        ),
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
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
                  aria-label={`Actions for ${hospital.code}`}
                />
              }
            >
              <MoreVertical />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(hospital)}>
                <Pencil data-icon="inline-start" />
                Edit site
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => onDelete(hospital)}
              >
                <Trash2 data-icon="inline-start" />
                Delete site
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];
}

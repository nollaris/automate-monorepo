"use client";

import React from "react";
import Link from "next/link";
import type { User } from "@/types/domain";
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
import {
  ClipboardCheck,
  KeyRound,
  MoreVertical,
  Pencil,
  Shield,
  Trash2,
  UserCog,
} from "lucide-react";

export const USER_COLUMN_LABELS: Record<string, string> = {
  index: "#",
  username: "ชื่อผู้ใช้",
  full_name: "ชื่อ-นามสกุล",
  role: "บทบาท",
  hospitals: "โรงพยาบาล",
  is_active: "สถานะ",
  must_change_password: "รหัสผ่าน",
  actions: "จัดการ",
};

export function RoleIndicator({ role }: { role: string }) {
  switch (role) {
    case "admin":
      return (
        <Badge variant="default">
          <Shield data-icon="inline-start" />
          ผู้ดูแลระบบ
        </Badge>
      );
    case "operator":
      return (
        <Badge variant="secondary">
          <UserCog data-icon="inline-start" />
          เจ้าหน้าที่ปฏิบัติการ
        </Badge>
      );
    case "audit":
      return (
        <Badge variant="outline">
          <ClipboardCheck data-icon="inline-start" />
          ผู้ตรวจสอบ
        </Badge>
      );
    default:
      return <Badge variant="outline">{role}</Badge>;
  }
}

export function HospitalScopeList({ codes }: { codes?: string[] }) {
  const list = codes || [];
  if (list.length === 0) {
    return <span className="text-xs text-muted-foreground">-</span>;
  }

  const visible = list.slice(0, 3);
  const overflow = list.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1" title={list.join(", ")}>
      {visible.map((code) => (
        <Badge key={code} variant="secondary" className="font-mono">
          {code}
        </Badge>
      ))}
      {overflow > 0 && (
        <Badge variant="outline" className="font-mono">
          +{overflow}
        </Badge>
      )}
    </div>
  );
}

interface GetUserColumnsOptions {
  currentUserId?: number;
  onResetPassword: (user: User) => void;
  onDelete: (user: User) => void;
}

export function getUserColumns({
  currentUserId,
  onResetPassword,
  onDelete,
}: GetUserColumnsOptions): ColumnDef<User>[] {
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
      accessorKey: "username",
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ชื่อผู้ใช้" />
      ),
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-semibold text-foreground">
              {u.username}
            </span>
            {u.id === currentUserId && (
              <Badge variant="secondary" className="font-mono">
                คุณ
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "full_name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="ชื่อ-นามสกุล" />
      ),
      cell: ({ row }) => (
        <span className="text-foreground">{row.original.full_name || "-"}</span>
      ),
    },
    {
      accessorKey: "role",
      header: "บทบาท",
      enableGlobalFilter: false,
      filterFn: "equals",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => <RoleIndicator role={row.original.role} />,
    },
    {
      id: "hospitals",
      enableSorting: false,
      enableGlobalFilter: false,
      header: "โรงพยาบาล",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <HospitalScopeList codes={row.original.hospital_codes} />
      ),
    },
    {
      accessorKey: "is_active",
      header: "สถานะ",
      enableGlobalFilter: false,
      filterFn: (row, _columnId, filterValue) => {
        if (filterValue === "active") return Boolean(row.original.is_active);
        if (filterValue === "disabled") return !row.original.is_active;
        return true;
      },
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) =>
        row.original.is_active ? (
          <Badge variant="secondary">ใช้งานอยู่</Badge>
        ) : (
          <Badge variant="outline">ปิดใช้งาน</Badge>
        ),
    },
    {
      accessorKey: "must_change_password",
      header: "รหัสผ่าน",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) =>
        row.original.must_change_password ? (
          <Badge variant="outline">ต้องเปลี่ยนรหัส</Badge>
        ) : (
          <span className="text-xs text-muted-foreground">ปกติ</span>
        ),
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: "จัดการ",
      meta: { headerClassName: "w-16 text-right", cellClassName: "text-right" },
      cell: ({ row }) => {
        const u = row.original;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`จัดการบัญชี ${u.username}`}
                />
              }
            >
              <MoreVertical />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                render={<Link href={`/users/${u.id}`} className="w-full" />}
              >
                <Pencil />
                <span>แก้ไขผู้ใช้งาน</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onResetPassword(u)}>
                <KeyRound />
                <span>รีเซ็ตรหัสผ่าน</span>
              </DropdownMenuItem>
              {u.id !== currentUserId && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => onDelete(u)}
                  >
                    <Trash2 />
                    <span>ลบบัญชีผู้ใช้งาน</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];
}

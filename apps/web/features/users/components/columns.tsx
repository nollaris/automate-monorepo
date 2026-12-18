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
  username: "Username",
  full_name: "Full name",
  role: "Role",
  hospitals: "Hospitals",
  is_active: "Status",
  must_change_password: "Password",
  actions: "Actions",
};

export function RoleIndicator({ role }: { role: string }) {
  switch (role) {
    case "admin":
      return (
        <Badge variant="default">
          <Shield data-icon="inline-start" />
          Admin
        </Badge>
      );
    case "operator":
      return (
        <Badge variant="secondary">
          <UserCog data-icon="inline-start" />
          Operator
        </Badge>
      );
    case "audit":
      return (
        <Badge variant="outline">
          <ClipboardCheck data-icon="inline-start" />
          Audit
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
        <DataTableColumnHeader column={column} title="Username" />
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
                You
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "full_name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Full name" />
      ),
      cell: ({ row }) => (
        <span className="text-foreground">{row.original.full_name || "-"}</span>
      ),
    },
    {
      accessorKey: "role",
      header: "Role",
      enableGlobalFilter: false,
      filterFn: "equals",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => <RoleIndicator role={row.original.role} />,
    },
    {
      id: "hospitals",
      enableSorting: false,
      enableGlobalFilter: false,
      header: "Hospitals",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <HospitalScopeList codes={row.original.hospital_codes} />
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      enableGlobalFilter: false,
      filterFn: (row, _columnId, filterValue) => {
        if (filterValue === "active") return Boolean(row.original.is_active);
        if (filterValue === "disabled") return !row.original.is_active;
        return true;
      },
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) =>
        row.original.is_active ? (
          <Badge variant="secondary">Active</Badge>
        ) : (
          <Badge variant="outline">Disabled</Badge>
        ),
    },
    {
      accessorKey: "must_change_password",
      header: "Password",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) =>
        row.original.must_change_password ? (
          <Badge variant="outline">Must change</Badge>
        ) : (
          <span className="text-xs text-muted-foreground">Normal</span>
        ),
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: "Actions",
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
                  aria-label={`Actions for ${u.username}`}
                />
              }
            >
              <MoreVertical />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem
                render={<Link href={`/users/${u.id}`} className="w-full" />}
              >
                <Pencil />
                <span>Edit user</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onResetPassword(u)}>
                <KeyRound />
                <span>Reset password</span>
              </DropdownMenuItem>
              {u.id !== currentUserId && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => onDelete(u)}
                  >
                    <Trash2 />
                    <span>Delete user</span>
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

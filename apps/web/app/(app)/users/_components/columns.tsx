"use client";

import React from "react";
import type { User } from "@/types";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { KeyRound, Pencil, Trash2 } from "lucide-react";

export const USER_COLUMN_LABELS: Record<string, string> = {
  index: "#",
  username: "Username",
  full_name: "Full Name",
  role: "Role",
  hospitals: "Hospitals",
  is_active: "Account Status",
  must_change_password: "Password",
  actions: "Actions",
};

interface GetUserColumnsOptions {
  currentUserId?: number;
  getRoleBadge: (role: string) => React.ReactNode;
  onEdit: (user: User) => void;
  onResetPassword: (user: User) => void;
  onDelete: (user: User) => void;
}

export function getUserColumns({
  currentUserId,
  getRoleBadge,
  onEdit,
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
        headerClassName: "text-center w-12 font-mono",
        cellClassName:
          "text-center text-muted-foreground font-mono text-[11px]",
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
          <span className="font-mono font-semibold text-foreground">
            {u.username}
            {u.id === currentUserId && (
              <span className="ml-1.5 text-[10px] bg-primary/10 text-primary px-1 py-0.5 rounded font-mono">
                (You)
              </span>
            )}
          </span>
        );
      },
    },
    {
      accessorKey: "full_name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Full Name" />
      ),
      cell: ({ row }) => (
        <span className="text-foreground font-medium">
          {row.original.full_name || "-"}
        </span>
      ),
    },
    {
      accessorKey: "role",
      header: "Role",
      meta: { headerClassName: "text-center", cellClassName: "text-center" },
      cell: ({ row }) => getRoleBadge(row.original.role),
    },
    {
      id: "hospitals",
      enableSorting: false,
      header: "Hospitals",
      cell: ({ row }) => {
        const codes = row.original.hospital_codes || [];
        if (codes.length === 0) {
          return <span className="text-[11px] text-muted-foreground">-</span>;
        }
        return (
          <div className="flex flex-wrap gap-1">
            {codes.map((code) => (
              <StatusBadge key={code} tone="neutral" className="font-mono text-[10px]">
                {code}
              </StatusBadge>
            ))}
          </div>
        );
      },
    },
    {
      accessorKey: "is_active",
      header: "Account Status",
      meta: { headerClassName: "text-center", cellClassName: "text-center" },
      cell: ({ row }) =>
        row.original.is_active ? (
          <StatusBadge tone="done">Active</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">Disabled</StatusBadge>
        ),
    },
    {
      accessorKey: "must_change_password",
      header: "Password",
      meta: { headerClassName: "text-center", cellClassName: "text-center" },
      cell: ({ row }) =>
        row.original.must_change_password ? (
          <span className="text-[11px] text-pending font-medium">
            Must change
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">Normal</span>
        ),
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: "Actions",
      meta: { headerClassName: "text-right w-36", cellClassName: "text-right" },
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onEdit(u)}
              title="Edit user"
              aria-label={`Edit ${u.username}`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onResetPassword(u)}
              title="Reset password"
              aria-label={`Reset password for ${u.username}`}
              className="text-pending hover:bg-pending-surface hover:text-pending"
            >
              <KeyRound className="w-3.5 h-3.5" />
            </Button>
            {u.id !== currentUserId && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => onDelete(u)}
                title="Delete user"
                aria-label={`Delete ${u.username}`}
                className="hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];
}

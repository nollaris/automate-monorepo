"use client";

import React from "react";
import type { User } from "@/types";
import { Button } from "@repo/ui/components/button";
import {
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import {
  ClipboardCheck,
  KeyRound,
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
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Shield className="w-3.5 h-3.5 text-foreground shrink-0" />
          <span>Admin</span>
        </span>
      );
    case "operator":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
          <UserCog className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <span>Operator</span>
        </span>
      );
    case "audit":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Audit</span>
        </span>
      );
    default:
      return <span className="text-xs text-muted-foreground">{role}</span>;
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
        <span
          key={code}
          className="inline-flex items-center rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] leading-none text-secondary-foreground"
        >
          {code}
        </span>
      ))}
      {overflow > 0 && (
        <span className="inline-flex items-center rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground">
          +{overflow}
        </span>
      )}
    </div>
  );
}

interface GetUserColumnsOptions {
  currentUserId?: number;
  onEdit: (user: User) => void;
  onResetPassword: (user: User) => void;
  onDelete: (user: User) => void;
}

export function getUserColumns({
  currentUserId,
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
        headerClassName: "text-right w-12 font-mono",
        cellClassName:
          "text-right text-muted-foreground font-mono text-[11px] tabular-nums",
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
              <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono">
                You
              </span>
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
        <span className="text-foreground">
          {row.original.full_name || "-"}
        </span>
      ),
    },
    {
      accessorKey: "role",
      header: "Role",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => <RoleIndicator role={row.original.role} />,
    },
    {
      id: "hospitals",
      enableSorting: false,
      header: "Hospitals",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) => (
        <HospitalScopeList codes={row.original.hospital_codes} />
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) =>
        row.original.is_active ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-done shrink-0"
            />
            <span>Active</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-muted-foreground/60 shrink-0"
            />
            <span>Disabled</span>
          </span>
        ),
    },
    {
      accessorKey: "must_change_password",
      header: "Password",
      meta: { headerClassName: "text-left", cellClassName: "text-left" },
      cell: ({ row }) =>
        row.original.must_change_password ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-pending">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-pending shrink-0"
            />
            <span>Must change</span>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">Normal</span>
        ),
    },
    {
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: "Actions",
      meta: { headerClassName: "text-right w-28", cellClassName: "text-right" },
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
                className="text-muted-foreground hover:text-destructive hover:bg-destructive-surface"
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

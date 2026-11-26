"use client";

import React, { useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/app/_lib/auth-context";
import { requestService, userService } from "@/lib/api";
import { requestKeys, userKeys } from "@/lib/query-keys";
import type { User } from "@/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  type ColumnFiltersState,
} from "@repo/ui/components/data-table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { StatusAlert } from "@/components/status-alert";
import {
  getUserColumns,
  USER_COLUMN_LABELS,
} from "./_components/columns";
import { UserFormModal } from "./_components/user-form-modal";
import { ResetPasswordModal } from "./_components/reset-password-modal";
import {
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";

type RoleFilter = "all" | "admin" | "operator" | "audit";
type StatusFilter = "all" | "active" | "disabled";

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resettingUser, setResettingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [actionError, setActionError] = useState("");

  const usersQuery = useQuery({
    queryKey: userKeys.list(),
    queryFn: () => userService.listUsers(),
  });

  const filtersQuery = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: () =>
      requestService
        .getFilterOptions()
        .catch(() => ({ hospitals: [], scopes: [] })),
  });

  const users = usersQuery.data?.users ?? [];
  const hospitals = filtersQuery.data?.hospitals ?? [];
  const loading = usersQuery.isLoading;

  const stats = useMemo(() => {
    let active = 0;
    let disabled = 0;
    let mustChangePassword = 0;
    for (const u of users) {
      if (u.is_active) active += 1;
      else disabled += 1;
      if (u.must_change_password) mustChangePassword += 1;
    }
    return {
      total: users.length,
      active,
      disabled,
      mustChangePassword,
    };
  }, [users]);

  const columnFilters = useMemo<ColumnFiltersState>(() => {
    const filters: ColumnFiltersState = [];
    if (roleFilter !== "all") {
      filters.push({ id: "role", value: roleFilter });
    }
    if (statusFilter !== "all") {
      filters.push({ id: "is_active", value: statusFilter });
    }
    return filters;
  }, [roleFilter, statusFilter]);

  const hasActiveFilters =
    search.trim() !== "" || roleFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
  };

  const updateUserMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: Parameters<typeof userService.updateUser>[1];
    }) => userService.updateUser(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: number;
      payload: Parameters<typeof userService.resetPassword>[1];
    }) => userService.resetPassword(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: number) => userService.deleteUser(userId),
    onSuccess: (_res, userId) => {
      setDeletingUser(null);
      setActionError("");
      queryClient.setQueryData<{ users: User[] }>(userKeys.list(), (prev) =>
        prev ? { users: prev.users.filter((u) => u.id !== userId) } : prev,
      );
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete user account.",
      );
    },
  });

  const handleUpdateUser = async (
    data: Parameters<typeof userService.updateUser>[1],
  ) => {
    if (!editingUser) return;
    await updateUserMutation.mutateAsync({ id: editingUser.id, data });
  };

  const handleResetPassword = async (
    userId: number,
    payload: Parameters<typeof userService.resetPassword>[1],
  ) => {
    await resetPasswordMutation.mutateAsync({ userId, payload });
  };

  const requestDeleteUser = useCallback(
    (userToDelete: User) => {
      if (userToDelete.id === currentUser?.id) {
        setActionError("You cannot delete your own account.");
        return;
      }
      setActionError("");
      setDeletingUser(userToDelete);
    },
    [currentUser?.id],
  );

  const confirmDeleteUser = () => {
    if (!deletingUser) return;
    deleteUserMutation.mutate(deletingUser.id);
  };

  const columns = useMemo(
    () =>
      getUserColumns({
        currentUserId: currentUser?.id,
        onEdit: setEditingUser,
        onResetPassword: setResettingUser,
        onDelete: requestDeleteUser,
      }),
    [currentUser?.id, requestDeleteUser],
  );

  return (
    <div className="w-full space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">
            Users
          </h1>
          <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
            Manage operator, audit, and administrator access scopes
          </p>
        </div>
        <Button
          size="sm"
          nativeButton={false}
          render={<Link href="/users/new" />}
          className="shrink-0"
        >
          <UserPlus data-icon="inline-start" />
          <span>Add user</span>
        </Button>
      </div>

      {!loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card size="sm">
            <CardHeader>
              <CardDescription>Accounts</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.total}
              </CardTitle>
              <CardAction>
                <Users className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Active</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.active}
              </CardTitle>
              <CardAction>
                <UserCheck className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Disabled</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.disabled}
              </CardTitle>
              <CardAction>
                <UserX className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>Must change password</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.mustChangePassword}
              </CardTitle>
              <CardAction>
                <ShieldAlert className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>
        </div>
      )}

      {(usersQuery.isError || actionError) && (
        <StatusAlert
          tone="error"
          message={
            actionError ||
            (usersQuery.error instanceof Error
              ? usersQuery.error.message
              : "Failed to load user accounts")
          }
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      <DataTable
        columns={columns}
        data={users}
        isLoading={loading}
        loadingRows={5}
        getRowId={(u) => String(u.id)}
        globalFilter={search}
        onGlobalFilterChange={setSearch}
        columnFilters={columnFilters}
        initialPagination={{ pageIndex: 0, pageSize: 10 }}
        features={{
          enableSorting: true,
          enableFiltering: true,
          enableHiding: true,
          enablePagination: true,
        }}
        toolbar={(table) => (
          <DataTableToolbar
            actions={
              <DataTableViewOptions
                table={table}
                columnLabels={USER_COLUMN_LABELS}
              />
            }
          >
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search username or full name..."
                aria-label="Search username or full name"
              />
              {search && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            <Tabs
              value={roleFilter}
              onValueChange={(val) => {
                if (
                  val === "all" ||
                  val === "admin" ||
                  val === "operator" ||
                  val === "audit"
                ) {
                  setRoleFilter(val);
                }
              }}
            >
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="admin">Admin</TabsTrigger>
                <TabsTrigger value="operator">Operator</TabsTrigger>
                <TabsTrigger value="audit">Audit</TabsTrigger>
              </TabsList>
            </Tabs>

            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as StatusFilter)}
            >
              <SelectTrigger
                aria-label="Filter by account status"
                className="w-35"
              >
                <SelectValue>
                  {statusFilter === "all"
                    ? "All statuses"
                    : statusFilter === "active"
                      ? "Active only"
                      : "Disabled only"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active only</SelectItem>
                <SelectItem value="disabled">Disabled only</SelectItem>
              </SelectContent>
            </Select>
          </DataTableToolbar>
        )}
        emptyState={
          users.length === 0 ? (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users />
                </EmptyMedia>
                <EmptyTitle>No user accounts found</EmptyTitle>
                <EmptyDescription>
                  Create an operator, audit, or administrator account to grant
                  access.
                </EmptyDescription>
              </EmptyHeader>
              <Button
                size="sm"
                nativeButton={false}
                render={<Link href="/users/new" />}
              >
                <UserPlus data-icon="inline-start" />
                <span>Add user</span>
              </Button>
            </Empty>
          ) : (
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>No matching accounts</EmptyTitle>
                <EmptyDescription>
                  Adjust your search query or role and status filters to see
                  accounts.
                </EmptyDescription>
              </EmptyHeader>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </Empty>
          )
        }
        footer={(table) =>
          table.getFilteredRowModel().rows.length > 0 ? (
            <DataTablePagination
              table={table}
              pageSizeOptions={[10, 20, 50]}
              itemLabel="users"
            />
          ) : null
        }
      />

      <UserFormModal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        onSubmit={handleUpdateUser}
        user={editingUser}
        hospitals={hospitals}
      />

      <ResetPasswordModal
        isOpen={!!resettingUser}
        onClose={() => setResettingUser(null)}
        user={resettingUser}
        onSubmit={handleResetPassword}
      />

      <AlertDialog
        open={!!deletingUser}
        onOpenChange={(open) =>
          !deleteUserMutation.isPending && !open && setDeletingUser(null)
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete user account</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete 1 user account (
              <span className="font-mono font-semibold text-foreground">
                {deletingUser?.username}
              </span>
              ) and its hospital scope assignments. Active sessions for this
              account will be invalidated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteUserMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteUserMutation.isPending}
              onClick={confirmDeleteUser}
            >
              {deleteUserMutation.isPending ? "Deleting..." : "Delete user"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

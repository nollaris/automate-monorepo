"use client";

import React, { useState, useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { requestService, userService } from "@/lib/api";
import { requestKeys, userKeys } from "@/lib/query-keys";
import type { User } from "@/types";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Separator } from "@repo/ui/components/separator";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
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
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import {
  DataTable,
  DataTableViewOptions,
} from "@repo/ui/components/data-table";
import { StatusAlert } from "@/components/status-alert";
import {
  getUserColumns,
  HospitalScopeList,
  RoleIndicator,
  USER_COLUMN_LABELS,
} from "./columns";
import { UserFormModal } from "./user-form-modal";
import { ResetPasswordModal } from "./reset-password-modal";
import {
  KeyRound,
  Pencil,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

type RoleFilter = "all" | "admin" | "operator" | "audit";
type StatusFilter = "all" | "active" | "disabled";

const ROLE_FILTER_OPTIONS: { value: RoleFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "admin", label: "Admin" },
  { value: "operator", label: "Operator" },
  { value: "audit", label: "Audit" },
];

export function UsersView() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  // Filter states
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState(false);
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

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (statusFilter === "active" && !u.is_active) return false;
      if (statusFilter === "disabled" && u.is_active) return false;
      if (q) {
        const matchesUsername = u.username.toLowerCase().includes(q);
        const matchesName = (u.full_name || "").toLowerCase().includes(q);
        if (!matchesUsername && !matchesName) return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  const hasActiveFilters =
    search.trim() !== "" || roleFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
  };

  const createUserMutation = useMutation({
    mutationFn: (data: Parameters<typeof userService.createUser>[0]) =>
      userService.createUser(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });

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

  const handleCreateUser = async (
    data: Parameters<typeof userService.createUser>[0],
  ) => {
    await createUserMutation.mutateAsync(data);
  };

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
    <div className="space-y-4 w-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            IAM Directory
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-prose">
            Manage operator, audit, and administrator access scopes
          </p>
        </div>
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={() => setIsAddOpen(true)}
          className="shrink-0 gap-1.5"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Add user</span>
        </Button>
      </div>

      {/* One-line directory count strip */}
      {!loading && (
        <div className="bg-card rounded-md border border-border px-4 py-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <div className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-muted-foreground font-medium">Accounts</span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {stats.total}
            </span>
          </div>

          <Separator orientation="vertical" className="hidden xs:block h-3.5" />

          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-done shrink-0"
            />
            <span className="text-muted-foreground font-medium">Active</span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {stats.active}
            </span>
          </div>

          <Separator orientation="vertical" className="hidden xs:block h-3.5" />

          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-muted-foreground/60 shrink-0"
            />
            <span className="text-muted-foreground font-medium">Disabled</span>
            <span className="font-mono font-semibold text-muted-foreground tabular-nums">
              {stats.disabled}
            </span>
          </div>

          <Separator orientation="vertical" className="hidden xs:block h-3.5" />

          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-pending shrink-0"
            />
            <span className="text-pending font-medium">
              Must change password
            </span>
            <span className="font-mono font-semibold text-pending tabular-nums">
              {stats.mustChangePassword}
            </span>
          </div>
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

      {/* Search & Filter Controls */}
      {!loading && users.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search username or full name..."
              aria-label="Search username or full name"
              className="h-8 pl-8 pr-7 text-xs bg-card"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Role Filter */}
            <div
              role="group"
              aria-label="Filter by role"
              className="inline-flex items-center rounded-md border border-border bg-secondary/70 p-0.5"
            >
              {ROLE_FILTER_OPTIONS.map((opt) => {
                const active = roleFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRoleFilter(opt.value)}
                    className={cn(
                      "px-2.5 py-1 text-xs rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-card text-foreground font-medium shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Status Filter */}
            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as StatusFilter)}
            >
              <SelectTrigger
                aria-label="Filter by account status"
                className="h-8 w-[130px] text-xs bg-card"
              >
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active only</SelectItem>
                <SelectItem value="disabled">Disabled only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Users List / Table */}
      {loading ? (
        <div
          aria-busy="true"
          aria-label="Loading user directory"
          className="bg-card rounded-md border border-border overflow-hidden divide-y divide-border/70"
        >
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="px-4 py-3 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Skeleton className="h-4 w-8 shrink-0" />
                <Skeleton className="h-4 w-28 shrink-0" />
                <Skeleton className="h-4 w-40" />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-6 w-14" />
              </div>
            </div>
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="bg-card rounded-md border border-border overflow-hidden">
          <Empty className="border-0 rounded-none">
            <EmptyMedia>
              <Users className="w-5 h-5" />
            </EmptyMedia>
            <EmptyTitle>No user accounts found</EmptyTitle>
            <EmptyDescription className="max-w-prose">
              Create an operator, audit, or administrator account to grant
              access.
            </EmptyDescription>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setIsAddOpen(true)}
              className="mt-2 gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add user</span>
            </Button>
          </Empty>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="bg-card rounded-md border border-border overflow-hidden">
          <Empty className="border-0 rounded-none">
            <EmptyMedia>
              <Search className="w-5 h-5" />
            </EmptyMedia>
            <EmptyTitle>No matching accounts</EmptyTitle>
            <EmptyDescription className="max-w-prose">
              Adjust your search query or role and status filters to see
              accounts.
            </EmptyDescription>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
                className="mt-2"
              >
                Clear filters
              </Button>
            )}
          </Empty>
        </div>
      ) : (
        <>
          {/* Mobile Account List */}
          <div className="block md:hidden bg-card rounded-md border border-border overflow-hidden divide-y divide-border">
            {filteredUsers.map((u, idx) => {
              const leftEdgeClass = u.must_change_password
                ? "border-l-2 border-l-pending"
                : !u.is_active
                  ? "border-l-2 border-l-muted-foreground/50"
                  : "border-l-2 border-l-transparent";

              return (
                <div
                  key={u.id}
                  className={cn("p-3.5 space-y-2 text-xs", leftEdgeClass)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-muted-foreground tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="font-mono font-semibold text-foreground truncate">
                        {u.username}
                      </span>
                      {u.id === currentUser?.id && (
                        <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono shrink-0">
                          You
                        </span>
                      )}
                    </div>
                    <RoleIndicator role={u.role} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground truncate">
                      {u.full_name || "-"}
                    </span>
                    {u.is_active ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground shrink-0">
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-done shrink-0"
                        />
                        <span>Active</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-muted-foreground/60 shrink-0"
                        />
                        <span>Disabled</span>
                      </span>
                    )}
                  </div>

                  {u.hospital_codes && u.hospital_codes.length > 0 && (
                    <div className="pt-0.5">
                      <HospitalScopeList codes={u.hospital_codes} />
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border">
                    <span>
                      Password:{" "}
                      {u.must_change_password ? (
                        <span className="text-pending font-medium">
                          Must change
                        </span>
                      ) : (
                        <span>Normal</span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setEditingUser(u)}
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setResettingUser(u)}
                        className="border-pending/30 bg-pending-surface text-pending"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Reset</span>
                      </Button>
                      {u.id !== currentUser?.id && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => requestDeleteUser(u)}
                          aria-label={`Delete ${u.username}`}
                          className="border-destructive/30 bg-destructive-surface text-destructive"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={filteredUsers}
              getRowId={(u) => String(u.id)}
              features={{ enableSorting: true, enableHiding: true }}
              toolbar={(table) => (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground font-mono tabular-nums">
                    {hasActiveFilters
                      ? `Showing ${filteredUsers.length} of ${users.length} accounts`
                      : `${users.length} accounts`}
                  </span>
                  <DataTableViewOptions
                    table={table}
                    columnLabels={USER_COLUMN_LABELS}
                  />
                </div>
              )}
            />
          </div>
        </>
      )}

      {/* Modals */}
      <UserFormModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleCreateUser}
        hospitals={hospitals}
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
            <AlertDialogDescription className="max-w-prose">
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

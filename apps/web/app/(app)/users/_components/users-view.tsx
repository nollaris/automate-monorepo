"use client";

import React, { useState, useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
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
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  DataTable,
  DataTableViewOptions,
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
import { Skeleton } from "@repo/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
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
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";

type RoleFilter = "all" | "admin" | "operator" | "audit";
type StatusFilter = "all" | "active" | "disabled";

export function UsersView() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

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
          type="button"
          size="sm"
          onClick={() => setIsAddOpen(true)}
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

      {!loading && users.length > 0 && (
        <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center md:hidden">
          <InputGroup className="w-full sm:max-w-xs">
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

          <div className="flex flex-wrap items-center gap-2">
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
                className="w-[140px]"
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

      {loading ? (
        <Card>
          <CardContent className="space-y-3">
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-4 py-1"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Skeleton className="h-4 w-8 shrink-0" />
                  <Skeleton className="h-4 w-28 shrink-0" />
                  <Skeleton className="h-4 w-40" />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-6 w-14" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : users.length === 0 ? (
        <Card>
          <CardContent>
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
                type="button"
                size="sm"
                onClick={() => setIsAddOpen(true)}
              >
                <UserPlus data-icon="inline-start" />
                <span>Add user</span>
              </Button>
            </Empty>
          </CardContent>
        </Card>
      ) : filteredUsers.length === 0 ? (
        <Card>
          <CardContent>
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
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-2 md:hidden">
            {filteredUsers.map((u, idx) => (
              <Card key={u.id} size="sm">
                <CardContent className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="font-mono text-muted-foreground tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="truncate font-mono font-semibold">
                        {u.username}
                      </span>
                      {u.id === currentUser?.id && (
                        <Badge variant="secondary" className="font-mono">
                          You
                        </Badge>
                      )}
                    </div>
                    <RoleIndicator role={u.role} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-muted-foreground">
                      {u.full_name || "-"}
                    </span>
                    <Badge variant={u.is_active ? "secondary" : "outline"}>
                      {u.is_active ? "Active" : "Disabled"}
                    </Badge>
                  </div>

                  {u.hospital_codes && u.hospital_codes.length > 0 && (
                    <HospitalScopeList codes={u.hospital_codes} />
                  )}

                  <div className="flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground">
                    <span>
                      Password:{" "}
                      {u.must_change_password ? "Must change" : "Normal"}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setEditingUser(u)}
                      >
                        <Pencil data-icon="inline-start" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setResettingUser(u)}
                      >
                        <KeyRound data-icon="inline-start" />
                        <span>Reset</span>
                      </Button>
                      {u.id !== currentUser?.id && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon-xs"
                          onClick={() => requestDeleteUser(u)}
                          aria-label={`Delete ${u.username}`}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={filteredUsers}
              getRowId={(u) => String(u.id)}
              features={{ enableSorting: true, enableHiding: true }}
              toolbar={(table) => (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-1 flex-wrap items-center gap-2">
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
                      onValueChange={(val) =>
                        setStatusFilter(val as StatusFilter)
                      }
                    >
                      <SelectTrigger
                        aria-label="Filter by account status"
                        className="w-[140px]"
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

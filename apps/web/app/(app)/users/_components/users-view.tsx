"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "@/context/auth-context";
import {
  requestService,
  userService,
  type RequestHospitalFilterOption,
} from "@/lib/api";
import type { User } from "@/types";
import { Button } from "@repo/ui/components/button";
import { Badge } from "@repo/ui/components/badge";
import { Skeleton } from "@repo/ui/components/skeleton";
import { notify as toast } from "@/lib/notify";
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
import { getUserColumns, USER_COLUMN_LABELS } from "./columns";
import { UserFormModal } from "./user-form-modal";
import { ResetPasswordModal } from "./reset-password-modal";
import {
  Shield,
  UserCog,
  ClipboardCheck,
  UserPlus,
  Pencil,
  KeyRound,
  Trash2,
  Users,
} from "lucide-react";

export function UsersView() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [hospitals, setHospitals] = useState<RequestHospitalFilterOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resettingUser, setResettingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      const [usersRes, filterRes] = await Promise.all([
        userService.listUsers(),
        requestService.getFilterOptions().catch(() => ({ hospitals: [], scopes: [] })),
      ]);
      setUsers(usersRes.users);
      setHospitals(filterRes.hospitals || []);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load user accounts",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (data: Parameters<typeof userService.createUser>[0]) => {
    const res = await userService.createUser(data);
    toast.success(res.message);
    loadUsers();
  };

  const handleUpdateUser = async (data: Parameters<typeof userService.updateUser>[1]) => {
    if (!editingUser) return;
    const res = await userService.updateUser(editingUser.id, data);
    toast.success(res.message);
    loadUsers();
  };

  const handleResetPassword = async (
    userId: number,
    payload: Parameters<typeof userService.resetPassword>[1],
  ) => {
    const res = await userService.resetPassword(userId, payload);
    toast.success(res.message);
    loadUsers();
  };

  const requestDeleteUser = useCallback(
    (userToDelete: User) => {
      if (userToDelete.id === currentUser?.id) {
        toast.error("You cannot delete your own account.");
        return;
      }
      setDeletingUser(userToDelete);
    },
    [currentUser?.id],
  );

  const confirmDeleteUser = async () => {
    if (!deletingUser) return;
    try {
      setDeleting(true);
      const res = await userService.deleteUser(deletingUser.id);
      toast.success(res.message);
      setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id));
      setDeletingUser(null);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete user account.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const getRoleBadge = useCallback((role: string) => {
    switch (role) {
      case "admin":
        return (
          <Badge variant="danger" icon={<Shield className="w-3 h-3" />}>
            Admin
          </Badge>
        );
      case "operator":
        return (
          <Badge variant="info" icon={<UserCog className="w-3 h-3" />}>
            Operator
          </Badge>
        );
      case "audit":
        return (
          <Badge
            variant="neutral"
            icon={<ClipboardCheck className="w-3 h-3" />}
          >
            Audit
          </Badge>
        );
      default:
        return <Badge variant="neutral">{role}</Badge>;
    }
  }, []);

  const columns = useMemo(
    () =>
      getUserColumns({
        currentUserId: currentUser?.id,
        getRoleBadge,
        onEdit: setEditingUser,
        onResetPassword: setResettingUser,
        onDelete: requestDeleteUser,
      }),
    [currentUser?.id, getRoleBadge, requestDeleteUser],
  );

  return (
    <div className="space-y-4 w-full">
      {/* Header toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
        <div>
          <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            IAM Directory
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure operator and administrator account permissions
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => setIsAddOpen(true)}
          className="self-start sm:self-auto gap-1.5"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Add user</span>
        </Button>
      </div>

      {/* Users List / Table */}
      {loading ? (
        <div
          aria-busy="true"
          aria-label="Loading user directory"
          className="bg-card rounded-md border border-border shadow-xs overflow-hidden divide-y divide-border/70"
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
        <div className="bg-card rounded-md border border-border shadow-xs overflow-hidden">
          <Empty className="border-0 rounded-none">
            <EmptyMedia>
              <Users className="w-5 h-5" />
            </EmptyMedia>
            <EmptyTitle>No user accounts found</EmptyTitle>
            <EmptyDescription>
              Create an operator or administrator account to grant access.
            </EmptyDescription>
          </Empty>
        </div>
      ) : (
        <>
          {/* Mobile Card Stack */}
          <div className="block md:hidden bg-card rounded-md border border-border shadow-xs overflow-hidden divide-y divide-border">
              {users.map((u, idx) => (
                <div key={u.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-muted-foreground">
                        #{idx + 1}
                      </span>
                      <span className="font-mono font-semibold text-foreground truncate">
                        {u.username}
                      </span>
                      {u.id === currentUser?.id && (
                        <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono">
                          (You)
                        </span>
                      )}
                    </div>
                    {getRoleBadge(u.role)}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      {u.full_name || "-"}
                    </span>
                    <div>
                      {u.is_active ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="neutral">Disabled</Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border">
                    <span>
                      Password:{" "}
                      {u.must_change_password ? (
                        <span className="text-pending font-medium">
                          Must change
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Normal</span>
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
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block">
              <DataTable
                columns={columns}
                data={users}
                getRowId={(u) => String(u.id)}
                features={{ enableSorting: true, enableHiding: true }}
                toolbar={(table) => (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground font-mono">
                      {users.length} accounts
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
        onOpenChange={(open) => !deleting && !open && setDeletingUser(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete user account</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete user account{" "}
              <span className="font-mono font-semibold text-foreground">
                {deletingUser?.username}
              </span>
              ? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} onClick={confirmDeleteUser}>
              {deleting ? "Deleting..." : "Delete user"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

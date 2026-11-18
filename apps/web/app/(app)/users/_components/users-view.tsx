"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/auth-context";
import { userService } from "@/lib/api";
import type { User } from "@/types";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/skeleton";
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
} from "lucide-react";

export function UsersView() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resettingUser, setResettingUser] = useState<User | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await userService.listUsers();
      setUsers(res.users);
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to load user accounts",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (data: any) => {
    const res = await userService.createUser(data);
    setNotification({ type: "success", message: res.message });
    loadUsers();
  };

  const handleUpdateUser = async (data: any) => {
    if (!editingUser) return;
    const res = await userService.updateUser(editingUser.id, data);
    setNotification({ type: "success", message: res.message });
    loadUsers();
  };

  const handleResetPassword = async (userId: number, payload: any) => {
    const res = await userService.resetPassword(userId, payload);
    setNotification({ type: "success", message: res.message });
    loadUsers();
  };

  const handleDeleteUser = async (userToDelete: User) => {
    if (userToDelete.id === currentUser?.id) {
      alert("You cannot delete your own account.");
      return;
    }
    if (
      !window.confirm(
        `Are you sure you want to delete user account '${userToDelete.username}'?`,
      )
    )
      return;

    try {
      const res = await userService.deleteUser(userToDelete.id);
      setNotification({ type: "success", message: res.message });
      setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to delete user account.",
      });
    }
  };

  const getRoleBadge = (role: string) => {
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
  };

  return (
    <div className="space-y-4 w-full">
      {/* Header toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#e2e2dc] dark:border-[#283244]">
        <div>
          <h1 className="text-base sm:text-lg font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
            IAM Directory
          </h1>
          <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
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

      {/* Alert Notification */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Users Card Container */}
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] shadow-xs overflow-hidden">
        {loading ? (
          <div
            aria-busy="true"
            aria-label="Loading user directory"
            className="divide-y divide-[#e2e2dc]/70 dark:divide-[#283244]/70"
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
          <div className="px-6 py-12 text-center text-[#667085] text-xs">
            No user accounts found
          </div>
        ) : (
          <>
            {/* Mobile Card Stack */}
            <div className="block md:hidden divide-y divide-[#e2e2dc] dark:divide-[#283244]">
              {users.map((u, idx) => (
                <div key={u.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[#667085]">
                        #{idx + 1}
                      </span>
                      <span className="font-mono font-semibold text-[#1d2330] dark:text-[#f3f4f6] truncate">
                        {u.username}
                      </span>
                      {u.id === currentUser?.id && (
                        <span className="text-[10px] bg-[#2f5bea]/10 text-[#2f5bea] px-1.5 py-0.2 rounded font-mono">
                          (You)
                        </span>
                      )}
                    </div>
                    {getRoleBadge(u.role)}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#667085] dark:text-[#94a3b8]">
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

                  <div className="flex items-center justify-between text-[11px] text-[#667085] pt-2 border-t border-[#e2e2dc] dark:border-[#283244]">
                    <span>
                      Password:{" "}
                      {u.must_change_password ? (
                        <span className="text-[#d98a00] font-medium">
                          Must change
                        </span>
                      ) : (
                        <span className="text-[#667085]">Normal</span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingUser(u)}
                        className="px-2 py-1 rounded border border-[#e2e2dc] dark:border-[#283244] hover:bg-[#eeeee9] text-[#1d2330] dark:text-[#f3f4f6] text-xs font-medium transition cursor-pointer flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setResettingUser(u)}
                        className="px-2 py-1 rounded border border-[#d98a00]/30 bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00] text-xs font-medium transition cursor-pointer flex items-center gap-1"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                      {u.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          className="px-2 py-1 rounded border border-[#dc2626]/30 bg-[#fef2f2] dark:bg-[#2e1313] text-[#dc2626] text-xs font-medium transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f6f6f3]/80 dark:bg-[#11151c]/80 border-b border-[#e2e2dc] dark:border-[#283244] text-[#667085] dark:text-[#94a3b8] font-medium">
                    <th className="px-4 py-2.5 text-center w-12 font-mono">
                      #
                    </th>
                    <th className="px-4 py-2.5">Username</th>
                    <th className="px-4 py-2.5">Full Name</th>
                    <th className="px-4 py-2.5 text-center">Role</th>
                    <th className="px-4 py-2.5 text-center">Account Status</th>
                    <th className="px-4 py-2.5 text-center">Password</th>
                    <th className="px-4 py-2.5 text-right w-36">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e2dc]/70 dark:divide-[#283244]/70">
                  {users.map((u, idx) => (
                    <tr
                      key={u.id}
                      className="hover:bg-[#f6f6f3]/60 dark:hover:bg-[#202735]/40 transition"
                    >
                      <td className="px-4 py-2.5 text-center text-[#667085] font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                        {u.username}
                        {u.id === currentUser?.id && (
                          <span className="ml-1.5 text-[10px] bg-[#2f5bea]/10 text-[#2f5bea] px-1 py-0.2 rounded font-mono">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[#1d2330] dark:text-[#f3f4f6] font-medium">
                        {u.full_name || "-"}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {getRoleBadge(u.role)}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {u.is_active ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="neutral">Disabled</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {u.must_change_password ? (
                          <span className="text-[11px] text-[#d98a00] font-medium">
                            Must change
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#667085]">
                            Normal
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingUser(u)}
                            title="Edit user"
                            className="p-1 rounded text-[#667085] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] hover:bg-[#eeeee9] dark:hover:bg-[#202735] transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setResettingUser(u)}
                            title="Reset password"
                            className="p-1 rounded text-[#d98a00] hover:bg-[#fdf6ea] dark:hover:bg-[#2b2210] transition cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          {u.id !== currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              title="Delete user"
                              className="p-1 rounded text-[#667085] hover:text-[#dc2626] hover:bg-[#fef2f2] dark:hover:bg-[#2e1313] transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      <UserFormModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleCreateUser}
      />

      <UserFormModal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        onSubmit={handleUpdateUser}
        user={editingUser}
      />

      <ResetPasswordModal
        isOpen={!!resettingUser}
        onClose={() => setResettingUser(null)}
        user={resettingUser}
        onSubmit={handleResetPassword}
      />
    </div>
  );
}

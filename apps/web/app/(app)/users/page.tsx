"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { userService } from "@/lib/api";
import type { User } from "@/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { UserFormModal } from "@/components/user-form-modal";
import { ResetPasswordModal } from "@/components/reset-password-modal";
import {
  Shield,
  UserCog,
  ClipboardCheck,
  UserPlus,
  Loader2,
  Pencil,
  KeyRound,
  Trash2,
} from "lucide-react";

export default function UsersPage() {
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
      alert("You cannot delete your own account");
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
        message: err.message || "Failed to delete user account",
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
          <Badge variant="neutral" icon={<ClipboardCheck className="w-3 h-3" />}>
            Audit
          </Badge>
        );
      default:
        return <Badge variant="neutral">{role}</Badge>;
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            System User Management (IAM Users)
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
            Configure Role-Based Access Control (RBAC) and manage administrative credentials.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => setIsAddOpen(true)}
          className="self-start sm:self-auto min-h-[40px]"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add New User</span>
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
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading ? (
          <div className="px-6 py-12 text-center text-slate-400 dark:text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
            <p>Loading user accounts...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="px-6 py-12 text-center text-slate-400 dark:text-slate-500">
            No user accounts found
          </div>
        ) : (
          <>
            {/* Mobile Card Stack (< 768px md:hidden) */}
            <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u, idx) => (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                        #{idx + 1}
                      </span>
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {u.username}
                      </span>
                      {u.id === currentUser?.id && (
                        <span className="text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-md font-normal shrink-0">
                          (You)
                        </span>
                      )}
                    </div>
                    {getRoleBadge(u.role)}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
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

                  <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span>
                      Password:{" "}
                      {u.must_change_password ? (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          Must Change
                        </span>
                      ) : (
                        <span className="text-slate-500">Normal</span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingUser(u)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium transition cursor-pointer flex items-center gap-1 min-h-[36px]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setResettingUser(u)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 text-xs font-medium transition cursor-pointer flex items-center gap-1 min-h-[36px]"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Password</span>
                      </button>
                      {u.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-medium transition cursor-pointer flex items-center gap-1 min-h-[36px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View (≥ 768px hidden md:block) */}
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[750px]">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-[11px] uppercase tracking-wider">
                    <th className="px-5 py-3.5 text-center w-14">#</th>
                    <th className="px-5 py-3.5">Username</th>
                    <th className="px-5 py-3.5">Full Name</th>
                    <th className="px-5 py-3.5 text-center">Role</th>
                    <th className="px-5 py-3.5 text-center">Account Status</th>
                    <th className="px-5 py-3.5 text-center">Password</th>
                    <th className="px-5 py-3.5 text-center w-40">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u, idx) => (
                    <tr
                      key={u.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition"
                    >
                      <td className="px-5 py-3.5 text-center text-slate-400 dark:text-slate-500 font-mono text-xs">
                        {idx + 1}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-slate-100 font-mono text-xs">
                        {u.username}
                        {u.id === currentUser?.id && (
                          <span className="ml-1.5 text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-md font-normal">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300 font-medium">
                        {u.full_name || "-"}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {getRoleBadge(u.role)}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {u.is_active ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="neutral">Disabled</Badge>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {u.must_change_password ? (
                          <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                            Must Change
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            Normal
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingUser(u)}
                            title="Edit user"
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setResettingUser(u)}
                            title="Reset password"
                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 transition cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          {u.id !== currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              title="Delete user"
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition cursor-pointer"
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


"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Button } from "@repo/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import type { User } from "@/types";
import { generateRandomPassword, validatePasswordPolicy } from "@/lib/password";
import {
  User as UserIcon,
  Lock,
  Sparkles,
  Copy,
  Check,
  Eye,
  EyeOff,
  Contact,
} from "lucide-react";

type UserRole = User["role"];

interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User | null; // null/undefined = create mode, user = edit mode
  onSubmit: (payload: any) => Promise<void>;
}

export const UserFormModal: React.FC<UserFormModalProps> = ({
  isOpen,
  onClose,
  user,
  onSubmit,
}) => {
  const isEdit = Boolean(user);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("operator");
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (user) {
        setUsername(user.username);
        setFullName(user.full_name || "");
        setRole(user.role);
        setIsActive(Boolean(user.is_active));
        setPassword("");
        setShowPassword(false);
      } else {
        setUsername("");
        setPassword("");
        setShowPassword(false);
        setFullName("");
        setRole("operator");
        setMustChangePassword(true);
        setIsActive(true);
      }
      setError("");
      setCopied(false);
    }
  }, [isOpen, user]);

  const handleGeneratePassword = () => {
    const generated = generateRandomPassword(8);
    setPassword(generated);
    setShowPassword(true);
    setError("");
  };

  const handleCopy = () => {
    if (!password) return;
    navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!isEdit && !username.trim()) {
      setError("Please provide a username");
      return;
    }

    if (!isEdit) {
      const validation = validatePasswordPolicy(password, 8);
      if (!validation.valid) {
        setError(
          validation.errors[0] ||
            "Default password does not meet security policy requirements",
        );
        return;
      }
    }

    setIsLoading(true);
    try {
      if (isEdit) {
        await onSubmit({
          full_name: fullName.trim(),
          role,
          is_active: isActive,
        });
      } else {
        await onSubmit({
          username: username.trim(),
          password,
          full_name: fullName.trim(),
          role,
          must_change_password: mustChangePassword,
        });
      }
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save user");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? "Edit User" : "Add New User"}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400 text-xs">
            {error}
          </div>
        )}

        {!isEdit && (
          <Input
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. john.doe"
            icon={<UserIcon className="w-3.5 h-3.5" />}
            required
          />
        )}

        {!isEdit && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Default Password (at least 8 characters)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:hover:text-blue-400 flex items-center gap-1 transition cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Generate Secure Password</span>
                </button>
                {password && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1 transition cursor-pointer"
                    title="Copy password"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                icon={<Lock className="w-3.5 h-3.5" />}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              Password must be at least 8 characters.
            </p>
          </div>
        )}

        <Input
          label="Full Name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. John Doe"
          icon={<Contact className="w-3.5 h-3.5" />}
        />

        <div>
          <label className="block text-xs font-medium text-foreground mb-1.5">
            Role
          </label>
          <Select
            value={role}
            onValueChange={(val) => {
              if (val) setRole(val as "admin" | "operator" | "audit");
            }}
          >
            <SelectTrigger className="w-full h-9 text-xs sm:text-sm" aria-label="Role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="operator">
                Operator (Upload, view, toggle status)
              </SelectItem>
              <SelectItem value="admin">
                Administrator (Manage users, full privileges)
              </SelectItem>
              <SelectItem value="audit">Auditor (Read-only access)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isEdit ? (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isActiveCheck"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500"
            />
            <label
              htmlFor="isActiveCheck"
              className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Active Account
            </label>
          </div>
        ) : (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="mustChangeCheck"
              checked={mustChangePassword}
              onChange={(e) => setMustChangePassword(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500"
            />
            <label
              htmlFor="mustChangeCheck"
              className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Require password change on first sign in
            </label>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isLoading}
            type="button"
            className="justify-center"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            isLoading={isLoading}
            className="justify-center"
          >
            {isEdit ? "Save Changes" : "Create User"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

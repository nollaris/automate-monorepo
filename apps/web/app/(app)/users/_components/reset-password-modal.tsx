"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Button } from "@repo/ui/components/button";
import type { User } from "@/types";
import { generateRandomPassword, validatePasswordPolicy } from "@/lib/password";
import {
  KeyRound,
  Sparkles,
  Copy,
  Check,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";

interface ResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onSubmit: (
    userId: number,
    payload: { new_password: string; must_change_password?: boolean },
  ) => Promise<void>;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  isOpen,
  onClose,
  user,
  onSubmit,
}) => {
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNewPassword("");
      setShowPassword(false);
      setMustChangePassword(true);
      setError("");
      setCopied(false);
    }
  }, [isOpen, user]);

  if (!user) return null;

  const handleGeneratePassword = () => {
    const generated = generateRandomPassword(8);
    setNewPassword(generated);
    setShowPassword(true);
    setError("");
  };

  const handleCopy = () => {
    if (!newPassword) return;
    navigator.clipboard.writeText(newPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validation = validatePasswordPolicy(newPassword, 8);
    if (!validation.valid) {
      setError(
        validation.errors[0] || "Password must be at least 8 characters",
      );
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      await onSubmit(user.id, {
        new_password: newPassword,
        must_change_password: mustChangePassword,
      });
      setNewPassword("");
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to reset password");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-500" />
          <span>Reset User Password: {user.username}</span>
        </div>
      }
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400 text-xs">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            New Password (at least 8 characters)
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
            {newPassword && (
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
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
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

        <div className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            id="resetMustChangeCheck"
            checked={mustChangePassword}
            onChange={(e) => setMustChangePassword(e.target.checked)}
            className="rounded text-blue-600 focus:ring-blue-500"
          />
          <label
            htmlFor="resetMustChangeCheck"
            className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Require password change on next sign in
          </label>
        </div>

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
            Reset Password
          </Button>
        </div>
      </form>
    </Modal>
  );
};

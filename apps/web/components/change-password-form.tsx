"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { authService } from "@/lib/api";
import { generateRandomPassword, validatePasswordPolicy } from "@/lib/password";
import { Input } from "@repo/ui/components/input";
import { Button } from "@repo/ui/components/button";
import { Alert } from "@repo/ui/components/alert";
import {
  Server,
  Sparkles,
  Copy,
  Check,
  Lock,
  Eye,
  EyeOff,
  CheckCheck,
  KeyRound,
  LogOut,
  ArrowLeft,
} from "lucide-react";

export interface ChangePasswordFormProps {
  variant?: "page" | "modal";
  onSuccess?: () => void;
}

export function ChangePasswordForm({
  variant = "page",
  onSuccess,
}: ChangePasswordFormProps) {
  const { user, refreshUser, logout } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [copied, setCopied] = useState(false);
  const router = useRouter();

  const handleGeneratePassword = () => {
    const generated = generateRandomPassword(8);
    setNewPassword(generated);
    setConfirmPassword(generated);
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
    setError("");
    setSuccess("");

    const validation = validatePasswordPolicy(newPassword, 8);
    if (!validation.valid) {
      setError(
        validation.errors[0] || "Password must be at least 8 characters.",
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirmation password do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await authService.changePassword(
        newPassword,
        confirmPassword,
      );
      setSuccess(res.message || "Password updated successfully.");
      await refreshUser();
      onSuccess?.();
      if (variant === "page") {
        setTimeout(() => {
          router.push("/");
        }, 1000);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to update password.";
      setError(message || "Failed to update password.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  const isMatching = confirmPassword ? newPassword === confirmPassword : true;

  const card = (
    <div className="w-full max-w-sm bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-6 sm:p-7 shadow-xs">
      {/* Brand Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-md bg-[#2f5bea] text-white flex items-center justify-center font-bold shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight block">
              AccessOps
            </span>
            <span className="text-[11px] text-[#667085] dark:text-[#94a3b8] block -mt-0.5">
              Security Policy
            </span>
          </div>
        </div>
        <h1
          id={variant === "modal" ? "force-change-password-title" : undefined}
          className="text-base font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight"
        >
          Change password
        </h1>
        <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
          {user?.must_change_password
            ? "First-time login: please set your operational password."
            : "Update your account access password."}
        </p>
      </div>

      {/* Alerts */}
      {error && (
        <div className="mb-4">
          <Alert type="error" message={error} onClose={() => setError("")} />
        </div>
      )}
      {success && (
        <div className="mb-4">
          <Alert type="success" message={success} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="new-password-input"
              className="block text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6]"
            >
              New password
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGeneratePassword}
                className="text-[11px] font-medium text-[#2f5bea] hover:underline flex items-center gap-1 transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Generate</span>
              </button>
              {newPassword && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-[11px] text-[#667085] hover:text-[#1d2330] dark:text-[#94a3b8] dark:hover:text-[#f3f4f6] flex items-center gap-1 transition cursor-pointer"
                  title="Copy password"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-[#1f8f5f]" />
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
              id="new-password-input"
              type={showPassword ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              icon={<Lock className="w-3.5 h-3.5" />}
              autoFocus={variant === "modal"}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-2 text-[#667085] hover:text-[#1d2330] dark:text-[#94a3b8] dark:hover:text-[#f3f4f6] transition cursor-pointer"
              tabIndex={-1}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <p className="text-[11px] text-[#667085] dark:text-[#94a3b8] mt-1 font-mono">
            Min 8 chars, uppercase, lowercase, number & symbol.
          </p>
        </div>

        <div>
          <div className="relative">
            <Input
              label="Confirm new password"
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              icon={<CheckCheck className="w-3.5 h-3.5" />}
              error={!isMatching ? "Passwords do not match." : undefined}
              required
            />
          </div>
        </div>

        <div className="pt-2">
          <Button
            variant="primary"
            size="md"
            type="submit"
            isLoading={loading}
            className="w-full"
          >
            <KeyRound className="w-4 h-4" />
            <span>Save password</span>
          </Button>
        </div>
      </form>

      <div className="mt-6 pt-4 border-t border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between text-xs">
        {!user?.must_change_password && variant === "page" ? (
          <Link
            href="/"
            className="text-[#667085] hover:text-[#1d2330] dark:text-[#94a3b8] dark:hover:text-[#f3f4f6] flex items-center gap-1 font-medium transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to overview</span>
          </Link>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={handleSignOut}
          className="text-[#dc2626] hover:underline flex items-center gap-1 font-medium cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  if (variant === "modal") {
    return card;
  }

  return (
    <div className="min-h-dvh w-full flex items-center justify-center p-4 bg-[#f6f6f3] dark:bg-[#11151c]">
      {card}
    </div>
  );
}

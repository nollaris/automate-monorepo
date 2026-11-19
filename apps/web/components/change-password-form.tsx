"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/auth-context";
import { authService } from "@/lib/api";
import { generateRandomPassword } from "@/lib/password";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "@/lib/schemas/auth";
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
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const [success, setSuccess] = useState("");
  const [copied, setCopied] = useState(false);
  const router = useRouter();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      newPassword: "",
      confirmPassword: "",
    },
  });

  const newPasswordValue = watch("newPassword");

  const handleGeneratePassword = () => {
    const generated = generateRandomPassword(8);
    setValue("newPassword", generated, { shouldValidate: true, shouldDirty: true });
    setValue("confirmPassword", generated, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setShowPassword(true);
    setServerError("");
  };

  const handleCopy = () => {
    if (!newPasswordValue) return;
    navigator.clipboard.writeText(newPasswordValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setServerError("");
    setSuccess("");
    try {
      const res = await authService.changePassword(
        values.newPassword,
        values.confirmPassword,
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
      setServerError(message || "Failed to update password.");
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  const card = (
    <div className="w-full max-w-sm bg-card rounded-md border border-border p-6 sm:p-7 shadow-xs">
      {/* Brand Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-semibold text-foreground tracking-tight block">
              AccessOps
            </span>
            <span className="text-[11px] text-muted-foreground block -mt-0.5">
              Security Policy
            </span>
          </div>
        </div>
        <h1
          id={variant === "modal" ? "force-change-password-title" : undefined}
          className="text-base font-semibold text-foreground tracking-tight"
        >
          Change password
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          {user?.must_change_password
            ? "First-time login: please set your operational password."
            : "Update your account access password."}
        </p>
      </div>

      {/* Alerts */}
      {serverError && (
        <div className="mb-4">
          <Alert
            type="error"
            message={serverError}
            onClose={() => setServerError("")}
          />
        </div>
      )}
      {success && (
        <div className="mb-4">
          <Alert type="success" message={success} />
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="new-password-input"
              className="block text-xs font-medium text-foreground"
            >
              New password
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGeneratePassword}
                className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1 transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Generate</span>
              </button>
              {newPasswordValue && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition cursor-pointer"
                  title="Copy password"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-done" />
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
              placeholder="••••••••"
              icon={<Lock className="w-3.5 h-3.5" />}
              error={errors.newPassword?.message}
              autoFocus={variant === "modal"}
              {...register("newPassword")}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-2 text-muted-foreground hover:text-foreground transition cursor-pointer"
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
          <p className="text-[11px] text-muted-foreground mt-1 font-mono">
            Min 8 chars, uppercase, lowercase, number & symbol.
          </p>
        </div>

        <div>
          <Input
            label="Confirm new password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            icon={<CheckCheck className="w-3.5 h-3.5" />}
            error={errors.confirmPassword?.message}
            {...register("confirmPassword")}
          />
        </div>

        <div className="pt-2">
          <Button
            variant="primary"
            size="md"
            type="submit"
            isLoading={isSubmitting}
            className="w-full"
          >
            <KeyRound className="w-4 h-4" />
            <span>Save password</span>
          </Button>
        </div>
      </form>

      <div className="mt-6 pt-4 border-t border-border flex items-center justify-between text-xs">
        {!user?.must_change_password && variant === "page" ? (
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground flex items-center gap-1 font-medium transition"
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
          className="text-destructive hover:underline flex items-center gap-1 font-medium cursor-pointer"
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
    <div className="min-h-dvh w-full flex items-center justify-center p-4 bg-background">
      {card}
    </div>
  );
}

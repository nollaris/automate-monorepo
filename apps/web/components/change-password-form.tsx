"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/auth-context";
import { authService } from "@/lib/api";
import { generateRandomPassword } from "@/lib/password";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "@/lib/schemas/auth";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import { Label } from "@repo/ui/components/label";
import { FormField } from "@/components/form-field";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Server,
  Sparkles,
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
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      newPassword: "",
      confirmPassword: "",
    },
  });

  const newPasswordValue = watch("newPassword");

  const changePasswordMutation = useMutation({
    mutationFn: (values: ChangePasswordFormValues) =>
      authService.changePassword(values.newPassword, values.confirmPassword),
    onSuccess: async (res) => {
      setSuccess(res.message || "Password updated successfully.");
      await refreshUser();
      onSuccess?.();
      if (variant === "page") {
        setTimeout(() => {
          router.push("/");
        }, 1000);
      }
    },
    onError: (err: unknown) => {
      const message =
        err instanceof Error ? err.message : "Failed to update password.";
      setServerError(message || "Failed to update password.");
    },
  });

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

  const onSubmit = (values: ChangePasswordFormValues) => {
    setServerError("");
    setSuccess("");
    changePasswordMutation.mutate(values);
  };

  const handleSignOut = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  const card = (
    <Card className="w-full max-w-sm py-0 shadow-xs">
      <CardContent className="p-6 sm:p-7">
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
            <StatusAlert
              tone="error"
              message={serverError}
              onClose={() => setServerError("")}
            />
          </div>
        )}
        {success && (
          <div className="mb-4">
            <StatusAlert tone="success" message={success} />
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label
                htmlFor="new-password-input"
                className="text-xs font-medium text-foreground"
              >
                New password
              </Label>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleGeneratePassword}
                  className="text-[11px] text-primary hover:text-primary px-1.5"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Generate</span>
                </Button>
                {newPasswordValue && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={handleCopy}
                    className="text-[11px] text-muted-foreground px-1.5"
                    title="Copy password"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-done" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </Button>
                )}
              </div>
            </div>

            <FormField
              id="new-password-input"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              icon={<Lock className="w-3.5 h-3.5" />}
              endAdornment={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </Button>
              }
              error={errors.newPassword?.message}
              autoFocus={variant === "modal"}
              {...register("newPassword")}
            />
            <p className="text-[11px] text-muted-foreground mt-1 font-mono">
              Min 8 chars, uppercase, lowercase, number & symbol.
            </p>
          </div>

          <FormField
            label="Confirm new password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            icon={<CheckCheck className="w-3.5 h-3.5" />}
            error={errors.confirmPassword?.message}
            {...register("confirmPassword")}
          />

          <div className="pt-2">
            <LoadingButton
              variant="default"
              size="default"
              type="submit"
              isLoading={changePasswordMutation.isPending}
              className="w-full"
            >
              <KeyRound className="w-4 h-4" />
              <span>Save password</span>
            </LoadingButton>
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

          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={handleSignOut}
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </Button>
        </div>
      </CardContent>
    </Card>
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

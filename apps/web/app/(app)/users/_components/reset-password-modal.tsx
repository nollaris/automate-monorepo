"use client";

import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import { AppDialog } from "@/components/app-dialog";
import { FormField } from "@/components/form-field";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import type { User } from "@/types";
import { generateRandomPassword } from "@/lib/password";
import {
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from "@/lib/schemas/user";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Sparkles,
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
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const [copied, setCopied] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema as any),
    defaultValues: {
      new_password: "",
      must_change_password: true,
    },
  });

  const newPasswordValue = watch("new_password");

  useEffect(() => {
    if (isOpen) {
      reset({
        new_password: "",
        must_change_password: true,
      });
      setShowPassword(false);
      setServerError("");
      setCopied(false);
    }
  }, [isOpen, user, reset]);

  if (!user) return null;

  const handleGeneratePassword = () => {
    const generated = generateRandomPassword(8);
    setValue("new_password", generated, {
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

  const onFormSubmit = async (values: ResetPasswordFormValues) => {
    setServerError("");
    try {
      await onSubmit(user.id, {
        new_password: values.new_password,
        must_change_password: values.must_change_password,
      });
      reset();
      onClose();
    } catch (err: unknown) {
      setServerError(
        err instanceof Error ? err.message : "Failed to reset password",
      );
    }
  };

  return (
    <AppDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-pending" />
          <span>Reset User Password: {user.username}</span>
        </div>
      }
      maxWidth="md"
    >
      <form
        onSubmit={handleSubmit(onFormSubmit)}
        className="space-y-4"
        noValidate
      >
        {serverError && <StatusAlert tone="error" message={serverError} />}

        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium text-foreground">
            New Password (at least 8 characters)
          </Label>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleGeneratePassword}
              className="text-xs text-primary hover:text-primary px-1.5"
            >
              <Sparkles className="w-3 h-3" />
              <span>Generate Secure Password</span>
            </Button>
            {newPasswordValue && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleCopy}
                className="text-xs text-muted-foreground px-1.5"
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
          error={errors.new_password?.message}
          {...register("new_password")}
        />

        <p className="text-[11px] text-muted-foreground mt-1">
          Password must be at least 8 characters.
        </p>

        <div className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            id="resetMustChangeCheck"
            className="rounded accent-primary focus:ring-ring"
            {...register("must_change_password")}
          />
          <Label
            htmlFor="resetMustChangeCheck"
            className="text-xs font-medium text-foreground cursor-pointer"
          >
            Require password change on next sign in
          </Label>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-border">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
            type="button"
            className="justify-center"
          >
            Cancel
          </Button>
          <LoadingButton
            variant="default"
            type="submit"
            isLoading={isSubmitting}
            className="justify-center"
          >
            Reset Password
          </LoadingButton>
        </div>
      </form>
    </AppDialog>
  );
};

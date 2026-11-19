"use client";

import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Button } from "@repo/ui/components/button";
import type { User } from "@/types";
import { generateRandomPassword } from "@/lib/password";
import {
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from "@/lib/schemas/user";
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
    <Modal
      isOpen={isOpen}
      onClose={onClose}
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
        {serverError && (
          <div className="p-3 rounded-md bg-destructive/10 border border-destructive/30 text-destructive text-xs">
            {serverError}
          </div>
        )}

        <div className="flex items-center justify-between">
          <label className="block text-xs font-medium text-foreground">
            New Password (at least 8 characters)
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGeneratePassword}
              className="text-xs font-medium text-primary hover:underline flex items-center gap-1 transition cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Generate Secure Password</span>
            </button>
            {newPasswordValue && (
              <button
                type="button"
                onClick={handleCopy}
                className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition cursor-pointer"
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
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            icon={<Lock className="w-3.5 h-3.5" />}
            error={errors.new_password?.message}
            {...register("new_password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground transition cursor-pointer"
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
          <label
            htmlFor="resetMustChangeCheck"
            className="text-xs font-medium text-foreground cursor-pointer"
          >
            Require password change on next sign in
          </label>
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
          <Button
            variant="primary"
            type="submit"
            isLoading={isSubmitting}
            className="justify-center"
          >
            Reset Password
          </Button>
        </div>
      </form>
    </Modal>
  );
};

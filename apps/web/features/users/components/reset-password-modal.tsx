"use client";

import React, { useState, useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import { StatusToast } from "@/components/ui/status-toast";
import type { User } from "@/types/domain";
import { generateRandomPassword } from "@/lib/password";
import { copyToClipboard } from "@/lib/clipboard";
import {
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from "../schemas/user";
import { Check, Copy, Eye, EyeOff, Sparkles } from "lucide-react";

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
    control,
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
    void copyToClipboard(newPasswordValue);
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
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset Password: {user.username}</DialogTitle>
          <DialogDescription>
            Set a new temporary password for this account.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onFormSubmit)}
          className="space-y-4"
          noValidate
        >
          {serverError && <StatusToast tone="error" message={serverError} />}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="reset-password">New Password</Label>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleGeneratePassword}
                >
                  <Sparkles data-icon="inline-start" />
                  <span>Generate</span>
                </Button>
                {newPasswordValue && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={handleCopy}
                  >
                    {copied ? (
                      <Check data-icon="inline-start" />
                    ) : (
                      <Copy data-icon="inline-start" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </Button>
                )}
              </div>
            </div>

            <InputGroup>
              <InputGroupInput
                id="reset-password"
                type={showPassword ? "text" : "password"}
                placeholder="At least 8 characters"
                aria-invalid={Boolean(errors.new_password)}
                {...register("new_password")}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-xs"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            {errors.new_password?.message && (
              <p className="text-xs text-destructive">
                {errors.new_password.message}
              </p>
            )}
          </div>

          <Controller
            control={control}
            name="must_change_password"
            render={({ field }) => (
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <Label
                  htmlFor="resetMustChangeCheck"
                  className="cursor-pointer"
                >
                  Require password change on next sign in
                </Label>
                <Switch
                  id="resetMustChangeCheck"
                  checked={Boolean(field.value)}
                  onCheckedChange={field.onChange}
                />
              </div>
            )}
          />

          <DialogFooter>
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              type="button"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Spinner data-icon="inline-start" />}
              Reset Password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

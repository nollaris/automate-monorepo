"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/providers/auth-provider";
import { authService } from "@/lib/api/auth";
import { generateRandomPassword } from "@/lib/password";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "@/lib/schemas/auth";
import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import { CopyButton } from "@/components/copy-button";
import { FormField } from "@/components/form-field";
import { LoadingButton } from "@/components/loading-button";
import { PasswordInput } from "@/components/password-input";
import { StatusToast } from "@/components/status-toast";
import {
  CheckCheck,
  KeyRound,
  Lock,
  Sparkles,
} from "lucide-react";

export interface ChangePasswordFormProps {
  variant?: "page" | "modal" | "section";
  onSuccess?: () => void;
}

export function ChangePasswordForm({
  variant = "page",
  onSuccess,
}: ChangePasswordFormProps) {
  const { refreshUser } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const [success, setSuccess] = useState("");
  const router = useRouter();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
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
      setSuccess(res.message || "อัปเดตรหัสผ่านเรียบร้อยแล้ว");
      await refreshUser();
      onSuccess?.();
      if (variant === "section") {
        reset();
        setShowPassword(false);
      } else if (variant === "page") {
        setTimeout(() => {
          router.push("/");
        }, 1000);
      }
    },
    onError: (err: unknown) => {
      const message =
        err instanceof Error ? err.message : "ไม่สามารถอัปเดตรหัสผ่านได้";
      setServerError(message || "ไม่สามารถอัปเดตรหัสผ่านได้");
    },
  });

  const handleGeneratePassword = () => {
    const generated = generateRandomPassword(8);
    setValue("newPassword", generated, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("confirmPassword", generated, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setShowPassword(true);
    setServerError("");
  };

  const onSubmit = (values: ChangePasswordFormValues) => {
    setServerError("");
    setSuccess("");
    changePasswordMutation.mutate(values);
  };

  const formContent = (
    <>
      {/* Alerts */}
      {serverError && (
        <div className="mb-4">
          <StatusToast
            tone="error"
            message={serverError}
            onClose={() => setServerError("")}
          />
        </div>
      )}
      {success && (
        <div className="mb-4">
          <StatusToast
            tone="success"
            message={success}
            onClose={variant === "section" ? () => setSuccess("") : undefined}
          />
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-3.5"
        noValidate
      >
        <div
          className={
            variant === "section"
              ? "grid items-start gap-4 sm:grid-cols-2"
              : "space-y-3.5"
          }
        >
          <div>
            <div className="mb-1.5 flex min-h-5 items-center justify-between">
              <Label
                htmlFor="new-password-input"
                className="text-xs font-medium text-foreground"
              >
                รหัสผ่านใหม่
              </Label>
              <div className="flex items-center gap-1">
                {variant !== "section" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={handleGeneratePassword}
                    className="text-xs text-primary hover:text-primary px-1.5"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>สุ่มรหัสผ่าน</span>
                  </Button>
                )}
                {variant !== "section" && newPasswordValue && (
                  <CopyButton
                    text={newPasswordValue}
                    variant="ghost"
                    size="xs"
                    className="px-1.5 text-xs text-muted-foreground"
                  />
                )}
              </div>
            </div>

            <PasswordInput
              id="new-password-input"
              placeholder="••••••••"
              startIcon={<Lock className="size-3.5" />}
              visible={showPassword}
              onVisibleChange={setShowPassword}
              aria-invalid={Boolean(errors.newPassword)}
              autoFocus={variant === "modal"}
              {...register("newPassword")}
            />
            {errors.newPassword?.message && (
              <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                {errors.newPassword.message}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              อย่างน้อย 8 ตัวอักษร ประกอบด้วยพิมพ์ใหญ่ พิมพ์เล็ก ตัวเลข
              และอักขระพิเศษ
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex min-h-5 items-center">
              <Label
                htmlFor="confirm-password-input"
                className="text-xs font-medium text-foreground"
              >
                ยืนยันรหัสผ่านใหม่
              </Label>
            </div>
            <FormField
              id="confirm-password-input"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              icon={<CheckCheck className="w-3.5 h-3.5" />}
              error={errors.confirmPassword?.message}
              {...register("confirmPassword")}
            />
          </div>
        </div>

        <div className="pt-2">
          <LoadingButton
            variant="default"
            size="default"
            type="submit"
            isLoading={changePasswordMutation.isPending}
            className={variant === "section" ? "w-full sm:w-auto" : "w-full"}
          >
            <KeyRound className="w-4 h-4" />
            <span>บันทึกรหัสผ่าน</span>
          </LoadingButton>
        </div>
      </form>
    </>
  );

  if (variant === "section") {
    return (
      <section className="rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1 border-b border-border px-6 py-4">
          <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
            <KeyRound className="size-4 text-muted-foreground" />
            <span>เปลี่ยนรหัสผ่าน</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            อัปเดตรหัสผ่านสำหรับเข้าใช้งานบัญชีของคุณ
          </p>
        </div>
        <div className="px-6 py-5">{formContent}</div>
      </section>
    );
  }

  if (variant === "modal") {
    return formContent;
  }

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm rounded-[var(--radius-panel)] border border-border bg-card p-6">
        <div className="mb-5 space-y-1 border-b border-border pb-4 text-left">
          <h1 className="font-heading text-lg font-semibold text-foreground">
            เปลี่ยนรหัสผ่าน
          </h1>
          <p className="text-xs text-muted-foreground">
            อัปเดตรหัสผ่านบัญชีของคุณ
          </p>
        </div>
        {formContent}
      </div>
    </div>
  );
}

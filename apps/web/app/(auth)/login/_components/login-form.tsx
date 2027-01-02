"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/providers/auth-provider";
import { loginSchema, type LoginFormValues } from "@/lib/schemas/auth";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { LoadingButton } from "@/components/loading-button";
import { PasswordInput } from "@/components/password-input";
import { StatusToast } from "@/components/status-toast";

export function LoginForm() {
  const [serverError, setServerError] = useState("");
  const { login } = useAuth();
  const router = useRouter();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const loginMutation = useMutation({
    mutationFn: ({ username, password }: LoginFormValues) =>
      login(username.trim(), password),
    onSuccess: () => {
      router.replace("/");
    },
    onError: (err: unknown) => {
      const apiErr = err as {
        message?: string;
        response?: { data?: { detail?: string } };
      };
      const msg =
        apiErr?.message ||
        apiErr?.response?.data?.detail ||
        "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง";
      setServerError(msg);
    },
  });

  const onSubmit = (values: LoginFormValues) => {
    setServerError("");
    loginMutation.mutate(values);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="border-l-2 border-primary pl-3">
        <p className="font-heading text-lg font-semibold leading-tight text-foreground">
          Automate Monorepo
        </p>
        <p className="text-xs text-muted-foreground">
          ระบบทะเบียนคำขอ IT โรงพยาบาล
        </p>
      </div>

      <div className="rounded-[var(--radius-panel)] border border-border bg-card p-6">
        <div className="mb-5 space-y-1 border-b border-border pb-4 text-left">
          <h1 className="font-heading text-xl font-semibold text-foreground">
            เข้าสู่ระบบ
          </h1>
          <p className="text-xs text-muted-foreground">
            ลงชื่อเข้าใช้งานบัญชีเจ้าหน้าที่
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="grid gap-4"
          noValidate
        >
          {serverError && (
            <StatusToast
              tone="error"
              message={serverError}
              onClose={() => setServerError("")}
            />
          )}

          <div className="grid gap-1.5">
            <Label htmlFor="login-username">ชื่อผู้ใช้</Label>
            <Input
              id="login-username"
              type="text"
              placeholder="ระบุชื่อผู้ใช้"
              autoComplete="username"
              autoFocus
              aria-invalid={Boolean(errors.username)}
              aria-describedby={
                errors.username?.message ? "login-username-error" : undefined
              }
              {...register("username")}
            />
            {errors.username?.message && (
              <p
                id="login-username-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.username.message}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="login-password">รหัสผ่าน</Label>
            <PasswordInput
              id="login-password"
              placeholder="••••••••"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password?.message ? "login-password-error" : undefined
              }
              {...register("password")}
            />
            {errors.password?.message && (
              <p
                id="login-password-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {errors.password.message}
              </p>
            )}
          </div>

          <LoadingButton
            variant="default"
            size="default"
            type="submit"
            isLoading={loginMutation.isPending}
            className="mt-1 w-full"
          >
            <span>เข้าสู่ระบบ</span>
          </LoadingButton>
        </form>
      </div>

      <p className="text-left text-xs text-muted-foreground">
        สำหรับเจ้าหน้าที่ฝ่ายเทคโนโลยีสารสนเทศที่ได้รับอนุญาตเท่านั้น
      </p>
    </div>
  );
}

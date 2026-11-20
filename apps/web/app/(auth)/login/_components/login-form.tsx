"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/auth-context";
import { loginSchema, type LoginFormValues } from "@/lib/schemas/auth";
import { Card, CardContent } from "@repo/ui/components/card";
import { FormField } from "@/components/form-field";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import { ArrowRight, Lock, Server, User } from "lucide-react";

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
        "Invalid credentials. Please verify your username and password.";
      setServerError(msg);
    },
  });

  const onSubmit = (values: LoginFormValues) => {
    setServerError("");
    loginMutation.mutate(values);
  };

  return (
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
                Provisioning Desk
              </span>
            </div>
          </div>
          <h1 className="text-base font-semibold text-foreground tracking-tight">
            Sign in
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Directory & Mailbox provisioning management
          </p>
        </div>

        {/* Error Alert */}
        {serverError && (
          <div className="mb-4">
            <StatusAlert tone="error" message={serverError} />
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
          <FormField
            label="Username"
            type="text"
            placeholder="e.g. operator"
            icon={<User className="w-3.5 h-3.5" />}
            error={errors.username?.message}
            autoFocus
            {...register("username")}
          />

          <FormField
            label="Password"
            type="password"
            placeholder="••••••••"
            icon={<Lock className="w-3.5 h-3.5" />}
            error={errors.password?.message}
            {...register("password")}
          />

          <div className="pt-2">
            <LoadingButton
              variant="default"
              size="default"
              type="submit"
              isLoading={loginMutation.isPending}
              className="w-full"
            >
              <span>Sign in</span>
              <ArrowRight className="w-4 h-4" />
            </LoadingButton>
          </div>
        </form>

        {/* System footer hint */}
        <div className="mt-6 pt-4 border-t border-border text-center">
          <p className="text-[11px] text-muted-foreground">
            Authorized IT administration personnel only
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

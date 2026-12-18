"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/providers/auth-provider";
import { loginSchema, type LoginFormValues } from "../schemas/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import { LoadingButton } from "@/components/ui/loading-button";
import { StatusToast } from "@/components/ui/status-toast";
import { Eye, EyeOff, Server } from "lucide-react";

export function LoginForm() {
  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2 self-center font-medium">
        <div className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Server className="size-4" />
        </div>
        <span>Automate Monorepo</span>
      </div>

      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Welcome back</CardTitle>
          <CardDescription>
            Sign in to your Automate Monorepo account
          </CardDescription>
        </CardHeader>

        <CardContent>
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

            <div className="grid gap-2">
              <Label htmlFor="login-username">Username</Label>
              <Input
                id="login-username"
                type="text"
                placeholder="e.g. operator"
                autoComplete="username"
                autoFocus
                aria-invalid={Boolean(errors.username)}
                {...register("username")}
              />
              {errors.username?.message && (
                <p className="text-xs text-destructive">
                  {errors.username.message}
                </p>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="login-password">Password</Label>
              <InputGroup>
                <InputGroupInput
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                  {...register("password")}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {errors.password?.message && (
                <p className="text-xs text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>

            <LoadingButton
              variant="default"
              size="default"
              type="submit"
              isLoading={loginMutation.isPending}
              className="w-full"
            >
              <span>Sign in</span>
            </LoadingButton>
          </form>
        </CardContent>
      </Card>

      <p className="px-6 text-center text-xs text-muted-foreground">
        Authorized IT administration personnel only.
      </p>
    </div>
  );
}

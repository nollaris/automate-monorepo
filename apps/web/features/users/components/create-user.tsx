"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { requestService } from "@/lib/api/requests";
import { userService } from "@/lib/api/users";
import { requestKeys, userKeys } from "@/lib/query-keys";
import { generateRandomPassword } from "@/lib/password";
import { copyToClipboard } from "@/lib/clipboard";
import { createUserSchema, type CreateUserFormValues } from "../schemas/user";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Input } from "@repo/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import { StatusToast } from "@/components/ui/status-toast";
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from "lucide-react";

type UserRole = CreateUserFormValues["role"];

export default function CreateUserPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === "admin";

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const [copied, setCopied] = useState(false);

  const filtersQuery = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: () => requestService.getFilterOptions(),
    enabled: isAdmin,
  });

  const hospitals = filtersQuery.data?.hospitals ?? [];

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      username: "",
      password: "",
      full_name: "",
      role: "operator" as const,
      must_change_password: true,
      hospital_codes: [] as string[],
    },
  });

  const passwordValue = watch("password") || "";
  const selectedHospitalCodes = watch("hospital_codes") || [];

  const createUserMutation = useMutation({
    mutationFn: (data: Parameters<typeof userService.createUser>[0]) =>
      userService.createUser(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
      router.push("/users");
    },
    onError: (err: unknown) => {
      setServerError(
        err instanceof Error ? err.message : "Failed to create user",
      );
    },
  });

  const handleGeneratePassword = () => {
    const generated = generateRandomPassword(8);
    setValue("password", generated, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setShowPassword(true);
    setServerError("");
  };

  const handleCopy = () => {
    if (!passwordValue) return;
    void copyToClipboard(passwordValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const onSubmit = (values: CreateUserFormValues) => {
    setServerError("");
    createUserMutation.mutate({
      username: values.username.trim(),
      password: values.password,
      full_name: (values.full_name || "").trim(),
      role: values.role,
      must_change_password: Boolean(values.must_change_password),
      hospital_codes: values.hospital_codes || [],
    });
  };

  if (currentUser && !isAdmin) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>Access restricted</EmptyTitle>
              <EmptyDescription>
                User account creation is restricted to administrators.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/users" />}
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to Users</span>
        </Button>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-sm">
            <UserPlus className="size-4 text-muted-foreground" />
            <span>Create New User</span>
          </CardTitle>
          <CardDescription>
            Create a new account with role and hospital access scope.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            {serverError && <StatusToast tone="error" message={serverError} />}

            <div className="grid items-start gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex min-h-5 items-center">
                  <Label htmlFor="user-username">Username</Label>
                </div>
                <Input
                  id="user-username"
                  placeholder="e.g. john.doe"
                  aria-invalid={Boolean(errors.username)}
                  {...register("username")}
                />
                {errors.username?.message && (
                  <p className="text-xs text-destructive">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex min-h-5 items-center justify-between gap-2">
                  <Label htmlFor="user-password">Default Password</Label>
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
                    {passwordValue && (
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
                    id="user-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="At least 8 characters"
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
            </div>

            <div className="grid items-start gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="user-fullname">Full Name</Label>
                <Input
                  id="user-fullname"
                  placeholder="e.g. John Doe"
                  aria-invalid={Boolean(errors.full_name)}
                  {...register("full_name")}
                />
                {errors.full_name?.message && (
                  <p className="text-xs text-destructive">
                    {errors.full_name.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Role</Label>
                <Controller
                  control={control}
                  name="role"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(val) => {
                        if (val) field.onChange(val as UserRole);
                      }}
                    >
                      <SelectTrigger className="w-full" aria-label="Role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="operator">
                          Operator (Upload, view, toggle status)
                        </SelectItem>
                        <SelectItem value="admin">
                          Administrator (Manage users, full privileges)
                        </SelectItem>
                        <SelectItem value="audit">
                          Auditor (Read-only access)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.role?.message && (
                  <p className="text-xs text-destructive">
                    {errors.role.message}
                  </p>
                )}
              </div>
            </div>

            {hospitals.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Responsible Hospitals</Label>
                  <Badge variant="secondary" className="font-mono">
                    {selectedHospitalCodes.length} selected
                  </Badge>
                </div>
                <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2 lg:grid-cols-3">
                  {hospitals.map((h) => {
                    const checked = selectedHospitalCodes.includes(h.code);
                    const inputId = `hosp-${h.code}`;
                    return (
                      <label
                        key={h.code}
                        htmlFor={inputId}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs transition hover:bg-muted/60"
                      >
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...selectedHospitalCodes, h.code]
                              : selectedHospitalCodes.filter(
                                  (c) => c !== h.code,
                                );
                            setValue("hospital_codes", next, {
                              shouldDirty: true,
                            });
                          }}
                          className="accent-primary"
                        />
                        <span className="shrink-0 font-mono font-semibold">
                          {h.code}
                        </span>
                        <span className="truncate text-muted-foreground">
                          {h.name_th}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <Controller
              control={control}
              name="must_change_password"
              render={({ field }) => (
                <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <Label htmlFor="mustChangeCheck" className="cursor-pointer">
                    Require password change on first sign in
                  </Label>
                  <Switch
                    id="mustChangeCheck"
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                  />
                </div>
              )}
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href="/users" />}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createUserMutation.isPending}>
                {createUserMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                <span>Create User</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

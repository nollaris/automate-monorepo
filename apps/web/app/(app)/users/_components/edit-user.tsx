"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/app/_lib/auth-context";
import { requestService, userService } from "@/lib/api";
import { requestKeys, userKeys } from "@/lib/query-keys";
import {
  updateUserSchema,
  type UpdateUserFormValues,
} from "@/lib/schemas/user";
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
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import { StatusToast } from "@/components/status-toast";
import { ArrowLeft, ShieldAlert, UserCog } from "lucide-react";

type UserRole = UpdateUserFormValues["role"];

export default function EditUserPage() {
  const params = useParams();
  const id = (params?.id as string | undefined) ?? "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === "admin";

  const [serverError, setServerError] = useState("");

  const userQuery = useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => userService.getUser(id),
    enabled: isAdmin && Boolean(id),
  });

  const filtersQuery = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: () =>
      requestService
        .getFilterOptions()
        .catch(() => ({ hospitals: [], scopes: [] })),
    enabled: isAdmin,
  });

  const hospitals = filtersQuery.data?.hospitals ?? [];
  const targetUser = userQuery.data;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      full_name: "",
      role: "operator" as UserRole,
      is_active: true,
      hospital_codes: [] as string[],
    },
  });

  useEffect(() => {
    if (targetUser) {
      reset({
        full_name: targetUser.full_name || "",
        role: targetUser.role,
        is_active: Boolean(targetUser.is_active),
        hospital_codes: targetUser.hospital_codes || [],
      });
    }
  }, [targetUser, reset]);

  const selectedHospitalCodes = watch("hospital_codes") || [];

  const updateUserMutation = useMutation({
    mutationFn: (data: Parameters<typeof userService.updateUser>[1]) =>
      userService.updateUser(Number(id), data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
      queryClient.invalidateQueries({ queryKey: requestKeys.all });
      router.push("/users");
    },
    onError: (err: unknown) => {
      setServerError(
        err instanceof Error ? err.message : "Failed to update user",
      );
    },
  });

  const onSubmit = (values: UpdateUserFormValues) => {
    setServerError("");
    updateUserMutation.mutate({
      full_name: (values.full_name || "").trim(),
      role: values.role,
      is_active: Boolean(values.is_active),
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
                User account management is restricted to administrators.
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

      {userQuery.isLoading && (
        <Card aria-busy="true">
          <CardHeader className="border-b">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-full max-w-64" />
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      )}

      {userQuery.isError && (
        <StatusToast
          tone="error"
          message={
            userQuery.error instanceof Error
              ? userQuery.error.message
              : "Failed to load user account"
          }
        />
      )}

      {targetUser && (
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2 text-sm">
              <UserCog className="size-4 text-muted-foreground" />
              <span>Edit User</span>
              <Badge variant="secondary" className="font-mono">
                {targetUser.username}
              </Badge>
            </CardTitle>
            <CardDescription>
              Update role, status, and responsible hospitals for{" "}
              <span className="font-mono font-medium text-foreground">
                {targetUser.username}
              </span>
              . Changing responsible hospitals will automatically re-assign
              matching requests and remove assignments no longer held.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-4"
              noValidate
            >
              {serverError && (
                <StatusToast tone="error" message={serverError} />
              )}

              <div className="grid items-start gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="user-username">Username</Label>
                  <Input
                    id="user-username"
                    value={targetUser.username}
                    disabled
                    readOnly
                    className="font-mono"
                  />
                </div>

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

              {hospitals.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Responsible Hospitals</Label>
                    <Badge variant="secondary" className="font-mono">
                      {selectedHospitalCodes.length} selected
                    </Badge>
                  </div>
                  <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2 lg:grid-cols-3">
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
                name="is_active"
                render={({ field }) => (
                  <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                    <Label htmlFor="isActiveCheck" className="cursor-pointer">
                      Active Account
                    </Label>
                    <Switch
                      id="isActiveCheck"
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
                <Button type="submit" disabled={updateUserMutation.isPending}>
                  {updateUserMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  <span>Save Changes</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

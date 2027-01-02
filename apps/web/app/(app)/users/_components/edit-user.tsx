"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { useBreadcrumbLabel } from "@/providers/breadcrumb-provider";
import {
  requestService,
  type RequestFilterOptionsResponse,
} from "@/lib/api/requests";
import { userService } from "@/lib/api/users";
import type { User } from "@/types/domain";
import { requestKeys, userKeys } from "@/lib/query-keys";
import { getListReturnUrl } from "@/lib/list-return-url";
import { updateUserSchema, type UpdateUserFormValues } from "../_lib/user";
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
import { EditUserSkeleton } from "./users-skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import { StatusToast } from "@/components/status-toast";
import { ShieldAlert, UserCog } from "lucide-react";

type UserRole = UpdateUserFormValues["role"];

interface EditUserProps {
  initialUser?: User;
  initialFilters?: RequestFilterOptionsResponse;
}

export default function EditUserPage({
  initialUser,
  initialFilters,
}: EditUserProps = {}) {
  const params = useParams();
  const id = (params?.id as string | undefined) ?? "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === "admin";

  const [serverError, setServerError] = useState("");
  const [cancelHref, setCancelHref] = useState("/users");

  useEffect(() => {
    setCancelHref(getListReturnUrl("/users"));
  }, []);

  const userQuery = useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => userService.getUser(id),
    initialData: initialUser,
    enabled: isAdmin && Boolean(id),
  });

  const filtersQuery = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: () =>
      requestService
        .getFilterOptions()
        .catch(() => ({ hospitals: [], scopes: [] })),
    initialData: initialFilters,
    enabled: isAdmin,
  });

  const hospitals = filtersQuery.data?.hospitals ?? [];
  const targetUser = userQuery.data;
  useBreadcrumbLabel(targetUser?.username, {
    isError: userQuery.isError || (!userQuery.isLoading && !targetUser),
  });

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
      router.replace(getListReturnUrl("/users"));
    },
    onError: (err: unknown) => {
      setServerError(
        err instanceof Error ? err.message : "ไม่สามารถอัปเดตข้อมูลผู้ใช้ได้",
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
              <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
              <EmptyDescription>
                การจัดการบัญชีผู้ใช้งานจำกัดเฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      {userQuery.isLoading && <EditUserSkeleton showHeader={false} />}

      {userQuery.isError && (
        <StatusToast
          tone="error"
          message={
            userQuery.error instanceof Error
              ? userQuery.error.message
              : "ไม่สามารถโหลดข้อมูลบัญชีผู้ใช้ได้"
          }
        />
      )}

      {targetUser && (
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <UserCog className="size-4 text-muted-foreground" />
              <span>แก้ไขข้อมูลผู้ใช้งาน</span>
              <Badge variant="secondary" className="font-mono">
                {targetUser.username}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              อัปเดตบทบาท สถานะ และโรงพยาบาลที่รับผิดชอบสำหรับ{" "}
              <span className="font-mono font-medium text-foreground">
                {targetUser.username}
              </span>{" "}
              การเปลี่ยนโรงพยาบาลที่รับผิดชอบจะปรับการมอบหมายคำขอให้อัตโนมัติ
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
                  <Label htmlFor="user-username">ชื่อผู้ใช้</Label>
                  <Input
                    id="user-username"
                    value={targetUser.username}
                    disabled
                    readOnly
                    className="font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="user-fullname">ชื่อ-นามสกุล</Label>
                  <Input
                    id="user-fullname"
                    placeholder="เช่น สมชาย ใจดี"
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
                <Label>บทบาท</Label>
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
                      <SelectTrigger className="w-full" aria-label="บทบาท">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="operator">
                          เจ้าหน้าที่ปฏิบัติการ (นำเข้าไฟล์ ดูข้อมูล
                          อัปเดตสถานะ)
                        </SelectItem>
                        <SelectItem value="admin">
                          ผู้ดูแลระบบ (จัดการผู้ใช้ สิทธิ์เต็มระบบ)
                        </SelectItem>
                        <SelectItem value="audit">
                          ผู้ตรวจสอบ (ดูข้อมูลและตรวจสอบอย่างเดียว)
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
                    <Label>โรงพยาบาลที่รับผิดชอบ</Label>
                    <Badge variant="secondary" className="font-mono">
                      เลือกแล้ว {selectedHospitalCodes.length} แห่ง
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
                      เปิดใช้งานบัญชี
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
                  render={<Link href={cancelHref} />}
                >
                  ยกเลิก
                </Button>
                <Button type="submit" disabled={updateUserMutation.isPending}>
                  {updateUserMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  <span>บันทึกการเปลี่ยนแปลง</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

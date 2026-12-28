"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import {
  requestService,
  type RequestFilterOptionsResponse,
} from "@/lib/api/requests";
import { userService } from "@/lib/api/users";
import { requestKeys, userKeys } from "@/lib/query-keys";
import { getListReturnUrl } from "@/lib/list-return-url";
import { generateRandomPassword } from "@/lib/password";
import { copyToClipboard } from "@/lib/clipboard";
import { createUserSchema, type CreateUserFormValues } from "../_lib/user";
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
import { StatusToast } from "@/components/status-toast";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from "lucide-react";

type UserRole = CreateUserFormValues["role"];

interface CreateUserProps {
  initialFilters?: RequestFilterOptionsResponse;
}

export default function CreateUserPage({
  initialFilters,
}: CreateUserProps = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === "admin";

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState("");
  const [copied, setCopied] = useState(false);
  const [cancelHref, setCancelHref] = useState("/users");

  useEffect(() => {
    setCancelHref(getListReturnUrl("/users"));
  }, []);

  const filtersQuery = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: () => requestService.getFilterOptions(),
    initialData: initialFilters,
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
      router.replace(getListReturnUrl("/users"));
    },
    onError: (err: unknown) => {
      setServerError(
        err instanceof Error ? err.message : "ไม่สามารถสร้างบัญชีผู้ใช้งานได้",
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
              <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
              <EmptyDescription>
                การสร้างบัญชีผู้ใช้งานจำกัดเฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <UserPlus className="size-4 text-muted-foreground" />
            <span>สร้างบัญชีผู้ใช้งานใหม่</span>
          </CardTitle>
          <CardDescription className="text-xs">
            สร้างบัญชีใหม่พร้อมกำหนดบทบาทและโรงพยาบาลที่รับผิดชอบ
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
                  <Label htmlFor="user-username">ชื่อผู้ใช้</Label>
                </div>
                <Input
                  id="user-username"
                  placeholder="ระบุชื่อผู้ใช้"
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
                  <Label htmlFor="user-password">รหัสผ่านเริ่มต้น</Label>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={handleGeneratePassword}
                    >
                      <Sparkles data-icon="inline-start" />
                      <span>สุ่มรหัสผ่าน</span>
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
                        <span>{copied ? "คัดลอกแล้ว" : "คัดลอก"}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <InputGroup>
                  <InputGroupInput
                    id="user-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="อย่างน้อย 8 ตัวอักษร"
                    aria-invalid={Boolean(errors.password)}
                    {...register("password")}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={
                        showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"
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
            </div>

            {hospitals.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>โรงพยาบาลที่รับผิดชอบ</Label>
                  <Badge variant="secondary" className="font-mono">
                    เลือกแล้ว {selectedHospitalCodes.length} แห่ง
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
                    บังคับเปลี่ยนรหัสผ่านเมื่อเข้าสู่ระบบครั้งแรก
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
                render={<Link href={cancelHref} />}
              >
                ยกเลิก
              </Button>
              <Button type="submit" disabled={createUserMutation.isPending}>
                {createUserMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                <span>สร้างบัญชีผู้ใช้งาน</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

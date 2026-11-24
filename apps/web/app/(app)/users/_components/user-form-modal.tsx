"use client";

import React, { useState, useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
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
import { StatusAlert } from "@/components/status-alert";
import type { User } from "@/types";
import type { RequestHospitalFilterOption } from "@/lib/api";
import { generateRandomPassword } from "@/lib/password";
import { createUserSchema, updateUserSchema } from "@/lib/schemas/user";
import { Check, Copy, Eye, EyeOff, Sparkles } from "lucide-react";

type UserRole = User["role"];

type UserModalValues = {
  username?: string;
  password?: string;
  full_name?: string;
  role: UserRole;
  must_change_password?: boolean;
  is_active?: boolean;
  hospital_codes?: string[];
};

interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User | null;
  hospitals?: RequestHospitalFilterOption[];
  onSubmit: (payload: any) => Promise<void>;
}

export const UserFormModal: React.FC<UserFormModalProps> = ({
  isOpen,
  onClose,
  user,
  hospitals = [],
  onSubmit,
}) => {
  const isEdit = Boolean(user);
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
  } = useForm<UserModalValues>({
    resolver: zodResolver(
      (isEdit ? updateUserSchema : createUserSchema) as any,
    ),
    defaultValues: {
      username: "",
      password: "",
      full_name: "",
      role: "operator",
      must_change_password: true,
      is_active: true,
      hospital_codes: [],
    },
  });

  const passwordValue = watch("password") || "";
  const selectedHospitalCodes = watch("hospital_codes") || [];

  useEffect(() => {
    if (isOpen) {
      if (user) {
        reset({
          username: user.username,
          password: "",
          full_name: user.full_name || "",
          role: user.role,
          must_change_password: true,
          is_active: Boolean(user.is_active),
          hospital_codes: user.hospital_codes || [],
        });
      } else {
        reset({
          username: "",
          password: "",
          full_name: "",
          role: "operator",
          must_change_password: true,
          is_active: true,
          hospital_codes: [],
        });
      }
      setShowPassword(false);
      setServerError("");
      setCopied(false);
    }
  }, [isOpen, user, reset]);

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
    navigator.clipboard.writeText(passwordValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFormSubmit = async (values: UserModalValues) => {
    setServerError("");
    try {
      if (isEdit) {
        await onSubmit({
          full_name: (values.full_name || "").trim(),
          role: values.role,
          is_active: Boolean(values.is_active),
          hospital_codes: values.hospital_codes || [],
        });
      } else {
        await onSubmit({
          username: (values.username || "").trim(),
          password: values.password || "",
          full_name: (values.full_name || "").trim(),
          role: values.role,
          must_change_password: Boolean(values.must_change_password),
          hospital_codes: values.hospital_codes || [],
        });
      }
      onClose();
    } catch (err: unknown) {
      setServerError(
        err instanceof Error ? err.message : "Failed to save user",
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit User" : "Add New User"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Update role, status, and hospital assignments for ${user?.username}.`
              : "Create a new account with role and hospital access scope."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(handleFormSubmit)}
          className="space-y-4"
          noValidate
        >
          {serverError && <StatusAlert tone="error" message={serverError} />}

          {!isEdit && (
            <div className="space-y-1.5">
              <Label htmlFor="user-username">Username</Label>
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
          )}

          {!isEdit && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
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
          )}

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
              <p className="text-xs text-destructive">{errors.role.message}</p>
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
              <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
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
                            : selectedHospitalCodes.filter((c) => c !== h.code);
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

          {isEdit ? (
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
          ) : (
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
          )}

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
              {isEdit ? "Save Changes" : "Create User"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

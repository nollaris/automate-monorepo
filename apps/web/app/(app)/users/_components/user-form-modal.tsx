"use client";

import React, { useState, useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import { AppDialog } from "@/components/app-dialog";
import { FormField } from "@/components/form-field";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import type { User } from "@/types";
import type { RequestHospitalFilterOption } from "@/lib/api";
import { generateRandomPassword } from "@/lib/password";
import {
  createUserSchema,
  updateUserSchema,
} from "@/lib/schemas/user";
import {
  User as UserIcon,
  Lock,
  Sparkles,
  Copy,
  Check,
  Eye,
  EyeOff,
  Contact,
} from "lucide-react";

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
    resolver: zodResolver((isEdit ? updateUserSchema : createUserSchema) as any),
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
    setValue("password", generated, { shouldValidate: true, shouldDirty: true });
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
    <AppDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={isEdit ? "Edit User" : "Add New User"}
      maxWidth="md"
    >
      <form
        onSubmit={handleSubmit(handleFormSubmit)}
        className="space-y-4"
        noValidate
      >
        {serverError && <StatusAlert tone="error" message={serverError} />}

        {!isEdit && (
          <FormField
            label="Username"
            placeholder="e.g. john.doe"
            icon={<UserIcon className="w-3.5 h-3.5" />}
            error={errors.username?.message}
            {...register("username")}
          />
        )}

        {!isEdit && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label className="text-xs font-medium text-foreground">
                Default Password (at least 8 characters)
              </Label>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleGeneratePassword}
                  className="text-xs text-primary hover:text-primary px-1.5"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Generate Secure Password</span>
                </Button>
                {passwordValue && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={handleCopy}
                    className="text-xs text-muted-foreground px-1.5"
                    title="Copy password"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-done" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </Button>
                )}
              </div>
            </div>

            <FormField
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              icon={<Lock className="w-3.5 h-3.5" />}
              endAdornment={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </Button>
              }
              error={errors.password?.message}
              {...register("password")}
            />

            <p className="text-[11px] text-muted-foreground mt-1">
              Password must be at least 8 characters.
            </p>
          </div>
        )}

        <FormField
          label="Full Name"
          placeholder="e.g. John Doe"
          icon={<Contact className="w-3.5 h-3.5" />}
          error={errors.full_name?.message}
          {...register("full_name")}
        />

        <div>
          <label className="block text-xs font-medium text-foreground mb-1.5">
            Role
          </label>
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
                <SelectTrigger
                  className="w-full h-9 text-xs sm:text-sm"
                  aria-label="Role"
                >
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
            <p className="mt-1 text-xs text-destructive font-medium">
              {errors.role.message}
            </p>
          )}
        </div>

        {hospitals.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-foreground">
                Responsible Hospitals
              </label>
              <span className="text-[11px] font-mono text-muted-foreground">
                {selectedHospitalCodes.length} selected
              </span>
            </div>
            <div className="max-h-36 overflow-y-auto rounded-md border border-border bg-muted/20 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {hospitals.map((h) => {
                const checked = selectedHospitalCodes.includes(h.code);
                const inputId = `hosp-${h.code}`;
                return (
                  <label
                    key={h.code}
                    htmlFor={inputId}
                    className="flex items-center gap-2 rounded px-2 py-1 text-xs cursor-pointer hover:bg-muted/60 transition"
                  >
                    <input
                      id={inputId}
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...selectedHospitalCodes, h.code]
                          : selectedHospitalCodes.filter((c) => c !== h.code);
                        setValue("hospital_codes", next, { shouldDirty: true });
                      }}
                      className="rounded accent-primary focus:ring-ring"
                    />
                    <span className="font-mono font-semibold text-foreground shrink-0">
                      {h.code}
                    </span>
                    <span className="text-muted-foreground truncate">
                      {h.name_th}
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Incoming requests from selected hospitals are auto-assigned to this user.
            </p>
          </div>
        )}

        {isEdit ? (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isActiveCheck"
              className="rounded accent-primary focus:ring-ring"
              {...register("is_active")}
            />
            <label
              htmlFor="isActiveCheck"
              className="text-xs font-medium text-foreground cursor-pointer"
            >
              Active Account
            </label>
          </div>
        ) : (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="mustChangeCheck"
              className="rounded accent-primary focus:ring-ring"
              {...register("must_change_password")}
            />
            <label
              htmlFor="mustChangeCheck"
              className="text-xs font-medium text-foreground cursor-pointer"
            >
              Require password change on first sign in
            </label>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-border">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
            type="button"
            className="justify-center"
          >
            Cancel
          </Button>
          <LoadingButton
            variant="default"
            type="submit"
            isLoading={isSubmitting}
            className="justify-center"
          >
            {isEdit ? "Save Changes" : "Create User"}
          </LoadingButton>
        </div>
      </form>
    </AppDialog>
  );
};

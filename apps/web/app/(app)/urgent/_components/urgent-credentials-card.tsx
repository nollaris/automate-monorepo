"use client";

import React, { useState } from "react";
import type { UrgentRequestItem } from "@/lib/api/urgent";
import { formatThaiDateTime } from "@/lib/date";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { cn } from "@repo/ui/lib/utils";
import { Check, Copy, Eye, EyeOff, KeyRound, Lock, Trash2 } from "lucide-react";

interface UrgentCredentialsCardProps {
  item: UrgentRequestItem;
  canEdit: boolean;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  revealedPassword: string | null;
  newPassword: string;
  onNewPasswordChange: (value: string) => void;
  isSettingPassword: boolean;
  isRevealingPassword: boolean;
  isCopyingPassword: boolean;
  isDeletingPassword: boolean;
  onSetPassword: (password: string) => void;
  onToggleRevealPassword: () => void;
  onCopyPassword: () => void;
  onDeletePassword: () => void;
}

function CredentialCopyBox({
  label,
  value,
  copyKey,
  copiedKey,
  onCopy,
}: {
  label: string;
  value?: string | null;
  copyKey: string;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
}) {
  const displayValue = value?.trim() || "";
  const isCopied = copiedKey === copyKey;

  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
        <span
          className={cn(
            "min-w-0 truncate font-mono text-xs",
            displayValue
              ? "font-medium text-foreground"
              : "text-muted-foreground/70",
          )}
        >
          {displayValue || "-"}
        </span>
        {displayValue && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onCopy(displayValue, copyKey)}
            title={`คัดลอก${label}`}
            aria-label={`คัดลอก${label}`}
          >
            {isCopied ? (
              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

export function UrgentCredentialsCard({
  item,
  canEdit,
  copiedKey,
  onCopy,
  revealedPassword,
  newPassword,
  onNewPasswordChange,
  isSettingPassword,
  isRevealingPassword,
  isCopyingPassword,
  isDeletingPassword,
  onSetPassword,
  onToggleRevealPassword,
  onCopyPassword,
  onDeletePassword,
}: UrgentCredentialsCardProps) {
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound className="size-4 text-primary" />
          <span>บัญชีที่สร้างและรหัสผ่านชั่วคราว</span>
        </CardTitle>
        <CardDescription className="text-[11px]">
          รหัสผ่านเข้ารหัสด้วย AES-256-GCM และลบอัตโนมัติตามกำหนดเวลา
        </CardDescription>
        <CardAction>
          <Badge variant="outline" className="gap-1 text-[10px]">
            <Lock className="size-3" />
            {item.has_password ? "ตั้งรหัสผ่านแล้ว" : "ยังไม่มีรหัสผ่าน"}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CredentialCopyBox
            label="Username ที่สร้าง"
            value={item.provisioned_username}
            copyKey="provisioned_username"
            copiedKey={copiedKey}
            onCopy={onCopy}
          />
          <CredentialCopyBox
            label="Email ที่สร้าง"
            value={item.provisioned_email}
            copyKey="provisioned_email"
            copiedKey={copiedKey}
            onCopy={onCopy}
          />
        </div>

        {!canEdit ? (
          <div className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
            คุณไม่มีสิทธิ์เข้าถึงรหัสผ่านของงานเร่งด่วน
          </div>
        ) : (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  รหัสผ่านชั่วคราว
                </p>
                {revealedPassword && (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    ซ่อนอัตโนมัติใน 30 วินาที
                  </span>
                )}
              </div>

              {item.has_password ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
                    <span className="min-w-0 break-all font-mono text-sm text-foreground">
                      {revealedPassword ?? "••••••••••••"}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={isRevealingPassword}
                        onClick={onToggleRevealPassword}
                      >
                        {revealedPassword ? (
                          <>
                            <EyeOff data-icon="inline-start" />
                            ซ่อน
                          </>
                        ) : (
                          <>
                            <Eye data-icon="inline-start" />
                            ดู
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={isCopyingPassword}
                        onClick={onCopyPassword}
                      >
                        <Copy data-icon="inline-start" />
                        คัดลอก
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        disabled={isDeletingPassword}
                        onClick={() => setConfirmDeleteOpen(true)}
                      >
                        <Trash2 data-icon="inline-start" />
                        ลบ
                      </Button>
                    </div>
                  </div>
                  {item.password_expires_at && (
                    <p className="text-[11px] text-muted-foreground">
                      ลบอัตโนมัติ:{" "}
                      {formatThaiDateTime(item.password_expires_at)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {item.password_purged_at
                    ? `ลบรหัสผ่านแล้วเมื่อ ${formatThaiDateTime(item.password_purged_at)}`
                    : "ยังไม่ได้ตั้งรหัสผ่านสำหรับรายการนี้"}
                </p>
              )}
            </div>

            <form
              className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPassword.trim()) return;
                onSetPassword(newPassword);
              }}
            >
              <div className="relative flex-1 sm:max-w-sm">
                <Input
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => onNewPasswordChange(e.target.value)}
                  placeholder={
                    item.has_password
                      ? "ตั้งรหัสผ่านใหม่..."
                      : "ระบุรหัสผ่านชั่วคราว..."
                  }
                  autoComplete="new-password"
                  className="h-8 pr-9 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showNewPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  title={showNewPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                >
                  {showNewPassword ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </button>
              </div>
              <Button
                type="submit"
                size="sm"
                className="h-8 sm:shrink-0"
                disabled={!newPassword.trim() || isSettingPassword}
              >
                {item.has_password ? "เปลี่ยนรหัสผ่าน" : "บันทึกรหัสผ่าน"}
              </Button>
            </form>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบรหัสผ่าน</AlertDialogTitle>
            <AlertDialogDescription>
              รหัสผ่านชั่วคราวของรายการ {item.urgent_code} จะถูกลบออกจากระบบถาวร
              และไม่สามารถกู้คืนได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeletingPassword}
              onClick={() => {
                setConfirmDeleteOpen(false);
                onDeletePassword();
              }}
            >
              ลบรหัสผ่าน
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

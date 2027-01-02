"use client";

import React, { useState } from "react";
import type { UrgentRequestItem } from "@/lib/api/urgent";
import { formatThaiDateTime } from "@/lib/date";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PasswordInput } from "@/components/password-input";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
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
              <Check className="size-3.5 text-status-done" />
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
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  return (
    <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-4">
        <div className="space-y-0.5">
          <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
            <KeyRound className="size-4 text-primary" />
            <span>บัญชีที่สร้างและรหัสผ่านชั่วคราว</span>
          </h2>
          <p className="text-[11px] text-muted-foreground">
            รหัสผ่านเข้ารหัสด้วย AES-256-GCM และลบอัตโนมัติตามกำหนดเวลา
          </p>
        </div>
        <Badge
          variant="outline"
          className="gap-1 rounded-[var(--radius-panel)] text-[10px]"
        >
          <Lock className="size-3" />
          {item.has_password ? "ตั้งรหัสผ่านแล้ว" : "ยังไม่มีรหัสผ่าน"}
        </Badge>
      </div>

      <div className="space-y-4 p-6">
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
                  <span className="text-[11px] text-status-pending">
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
              <PasswordInput
                value={newPassword}
                onChange={(e) => onNewPasswordChange(e.target.value)}
                placeholder={
                  item.has_password
                    ? "ตั้งรหัสผ่านใหม่..."
                    : "ระบุรหัสผ่านชั่วคราว..."
                }
                autoComplete="new-password"
                containerClassName="h-8 flex-1 sm:max-w-sm"
                className="font-mono text-xs"
              />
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
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        size="sm"
        destructive
        title="ยืนยันการลบรหัสผ่าน"
        description={`รหัสผ่านชั่วคราวของรายการ ${item.urgent_code} จะถูกลบออกจากระบบถาวร และไม่สามารถกู้คืนได้`}
        confirmLabel="ลบรหัสผ่าน"
        loadingLabel="กำลังลบ..."
        isLoading={isDeletingPassword}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDeletePassword();
        }}
      />
    </section>
  );
}

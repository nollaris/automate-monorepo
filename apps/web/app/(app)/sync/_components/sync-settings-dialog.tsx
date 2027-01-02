"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { settingsService, type AutoSyncSettings } from "@/lib/api/settings";
import { settingsKeys } from "@/lib/query-keys";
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
import { Label } from "@repo/ui/components/label";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import { Eye, EyeOff, KeyRound, Save, Trash2 } from "lucide-react";

interface SyncSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: AutoSyncSettings | null | undefined;
  isRunning: boolean;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function SyncSettingsDialog({
  open,
  onOpenChange,
  settings,
  isRunning,
  onSuccess,
  onError,
}: SyncSettingsDialogProps) {
  const queryClient = useQueryClient();

  const [enabled, setEnabled] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState("60");
  const [portalUsername, setPortalUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError("");
    setNewPassword("");
    setShowPassword(false);
    setEnabled(Boolean(settings?.enabled));
    setIntervalMinutes(String(settings?.interval_minutes ?? 60));
    setPortalUsername(settings?.portal_username ?? "");
  }, [open, settings]);

  const hasSavedPassword = Boolean(settings?.has_password);
  const hasAnySavedAccount =
    hasSavedPassword || Boolean(settings?.portal_username?.trim());

  const parseValidInterval = () => {
    const parsed = Number.parseInt(intervalMinutes, 10);
    if (Number.isNaN(parsed) || parsed < 5 || parsed > 1440) {
      throw new Error("รอบเวลาต้องอยู่ระหว่าง 5 ถึง 1440 นาที");
    }
    return parsed;
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const parsedInterval = parseValidInterval();
      const trimmedUsername = portalUsername.trim();
      if (enabled && !trimmedUsername) {
        throw new Error("กรุณาระบุชื่อผู้ใช้พอร์ทัลก่อนเปิดซิงก์อัตโนมัติ");
      }
      if (enabled && !hasSavedPassword && !newPassword) {
        throw new Error("กรุณาระบุรหัสผ่านพอร์ทัลก่อนเปิดซิงก์อัตโนมัติ");
      }
      return settingsService.updateAutoSyncSettings({
        enabled,
        scope: "all",
        interval_minutes: parsedInterval,
        portal_username: trimmedUsername,
        portal_password: newPassword || null,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(settingsKeys.autoSync(), updated);
      setNewPassword("");
      setShowPassword(false);
      setFormError("");
      onError("");
      onSuccess(
        updated.enabled
          ? `บันทึกและเปิดซิงก์อัตโนมัติแล้ว ทุก ${updated.interval_minutes} นาที`
          : "บันทึกการตั้งค่าการซิงก์ข้อมูลแล้ว",
      );
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setFormError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกการตั้งค่าการซิงก์ข้อมูลได้",
      );
    },
  });

  const clearCredentialsMutation = useMutation({
    mutationFn: () => {
      const parsedInterval = Number.parseInt(intervalMinutes, 10);
      return settingsService.updateAutoSyncSettings({
        enabled: false,
        scope: "all",
        interval_minutes: Number.isNaN(parsedInterval)
          ? 60
          : Math.min(1440, Math.max(5, parsedInterval)),
        portal_username: "",
        portal_password: null,
        clear_credentials: true,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(settingsKeys.autoSync(), updated);
      setIsClearConfirmOpen(false);
      setEnabled(false);
      setPortalUsername("");
      setNewPassword("");
      setShowPassword(false);
      setFormError("");
      onError("");
      onSuccess("ล้างข้อมูลบัญชีพอร์ทัลที่บันทึกไว้แล้ว");
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setIsClearConfirmOpen(false);
      setFormError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถล้างข้อมูลบัญชีพอร์ทัลได้",
      );
    },
  });

  const isBusy = saveMutation.isPending || clearCredentialsMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    saveMutation.mutate();
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!isBusy) onOpenChange(next);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ตั้งค่าการซิงก์ข้อมูล</DialogTitle>
            <DialogDescription>
              กำหนดรอบเวลาซิงก์อัตโนมัติและบัญชีพอร์ทัลโรงพยาบาล
              (รหัสผ่านจะถูกเข้ารหัสก่อนจัดเก็บและไม่แสดงค่าเดิม)
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-md border border-border bg-muted/30 px-3 py-2.5">
              <div className="space-y-0.5">
                <Label
                  htmlFor="sync-dialog-enabled"
                  className="text-xs font-medium"
                >
                  เปิดใช้งานซิงก์อัตโนมัติตามรอบเวลา
                </Label>
                <p className="text-xs text-muted-foreground">
                  ดึงคำขอใหม่จากทุกพอร์ทัลอัตโนมัติตามรอบเวลาที่กำหนด
                </p>
              </div>
              <Switch
                id="sync-dialog-enabled"
                checked={enabled}
                onCheckedChange={setEnabled}
                disabled={isBusy}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sync-dialog-interval" className="text-xs">
                  รอบเวลาซิงก์ (นาที, 5–1440)
                </Label>
                <Input
                  id="sync-dialog-interval"
                  type="number"
                  min={5}
                  max={1440}
                  value={intervalMinutes}
                  onChange={(e) => setIntervalMinutes(e.target.value)}
                  disabled={isBusy}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sync-dialog-username" className="text-xs">
                  ชื่อผู้ใช้พอร์ทัล
                </Label>
                <Input
                  id="sync-dialog-username"
                  type="text"
                  autoComplete="off"
                  placeholder="ระบุชื่อผู้ใช้พอร์ทัล"
                  value={portalUsername}
                  onChange={(e) => setPortalUsername(e.target.value)}
                  disabled={isBusy}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sync-dialog-password" className="text-xs">
                {hasSavedPassword
                  ? "เปลี่ยนรหัสผ่านพอร์ทัล (เว้นว่างหากไม่ต้องการเปลี่ยน)"
                  : "รหัสผ่านพอร์ทัล"}
              </Label>
              <div className="relative">
                <KeyRound
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="sync-dialog-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder={
                    hasSavedPassword
                      ? "ตั้งค่าไว้แล้ว (เข้ารหัส) — กรอกเฉพาะเมื่อต้องการเปลี่ยน"
                      : "ระบุรหัสผ่านพอร์ทัล"
                  }
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={isBusy}
                  className="pl-8 pr-9"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  disabled={isBusy}
                >
                  {showPassword ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                ระบบจะไม่ส่งรหัสผ่านเดิมกลับมาแสดงที่หน้าเว็บเพื่อความปลอดภัย
              </p>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {formError}
              </p>
            )}

            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="w-full sm:w-auto">
                {hasAnySavedAccount && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setIsClearConfirmOpen(true)}
                    disabled={isBusy || isRunning}
                    className="w-full sm:w-auto"
                    title={
                      isRunning
                        ? "ไม่สามารถล้างบัญชีระหว่างที่กำลังซิงก์ข้อมูล"
                        : "ล้างชื่อผู้ใช้และรหัสผ่านที่บันทึกไว้"
                    }
                  >
                    <Trash2 data-icon="inline-start" />
                    <span>ล้างข้อมูลบัญชี</span>
                  </Button>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  disabled={isBusy}
                >
                  ยกเลิก
                </Button>
                <Button type="submit" size="sm" disabled={isBusy}>
                  {saveMutation.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Save data-icon="inline-start" />
                  )}
                  <span>บันทึกการตั้งค่า</span>
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={isClearConfirmOpen}
        onOpenChange={(next) => {
          if (!clearCredentialsMutation.isPending) setIsClearConfirmOpen(next);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการล้างข้อมูลบัญชีพอร์ทัล</AlertDialogTitle>
            <AlertDialogDescription>
              ระบบจะลบชื่อผู้ใช้และรหัสผ่านพอร์ทัลที่บันทึกไว้ทั้งหมด
              และปิดการทำงานซิงก์อัตโนมัติทันที
              การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearCredentialsMutation.isPending}>
              ยกเลิก
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={clearCredentialsMutation.isPending}
              onClick={() => clearCredentialsMutation.mutate()}
            >
              {clearCredentialsMutation.isPending
                ? "กำลังล้างข้อมูล..."
                : "ยืนยันล้างข้อมูล"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

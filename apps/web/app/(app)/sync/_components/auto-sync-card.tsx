"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsService } from "@/lib/api/settings";
import { settingsKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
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
import {
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Play,
  RefreshCw,
  Save,
} from "lucide-react";

interface AutoSyncCardProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onTriggerSync: () => void;
  isRunning: boolean;
  isTriggering: boolean;
}

export function AutoSyncCard({
  onSuccess,
  onError,
  onTriggerSync,
  isRunning,
  isTriggering,
}: AutoSyncCardProps) {
  const queryClient = useQueryClient();

  const autoSyncQuery = useQuery({
    queryKey: settingsKeys.autoSync(),
    queryFn: () => settingsService.getAutoSyncSettings(),
  });

  const [enabled, setEnabled] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState("60");
  const [portalUsername, setPortalUsername] = useState("");
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [modalPassword, setModalPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const cfg = autoSyncQuery.data;
    if (!cfg) return;
    setEnabled(cfg.enabled);
    setIntervalMinutes(String(cfg.interval_minutes));
    setPortalUsername(cfg.portal_username);
  }, [autoSyncQuery.data]);

  const parseValidInterval = () => {
    const parsed = Number.parseInt(intervalMinutes, 10);
    if (Number.isNaN(parsed) || parsed < 5 || parsed > 1440) {
      throw new Error("ช่วงเวลาต้องอยู่ระหว่าง 5 ถึง 1440 นาที");
    }
    return parsed;
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const parsedInterval = parseValidInterval();
      return settingsService.updateAutoSyncSettings({
        enabled,
        scope: "all",
        interval_minutes: parsedInterval,
        portal_username: portalUsername.trim(),
        portal_password: null,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(settingsKeys.autoSync(), updated);
      onError("");
      onSuccess(
        updated.enabled
          ? `เปิดใช้งานซิงก์อัตโนมัติแล้ว ทุก ${updated.interval_minutes} นาที`
          : "บันทึกการตั้งค่าซิงก์อัตโนมัติแล้ว",
      );
    },
    onError: (err: unknown) => {
      onError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกการตั้งค่าการซิงก์อัตโนมัติได้",
      );
    },
  });

  const savePasswordMutation = useMutation({
    mutationFn: () => {
      if (!modalPassword) {
        throw new Error("กรุณาระบุรหัสผ่านพอร์ทัล");
      }
      const parsedInterval = parseValidInterval();
      return settingsService.updateAutoSyncSettings({
        enabled,
        scope: "all",
        interval_minutes: parsedInterval,
        portal_username: portalUsername.trim(),
        portal_password: modalPassword,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(settingsKeys.autoSync(), updated);
      setModalPassword("");
      setShowPassword(false);
      setIsPasswordModalOpen(false);
      onError("");
      onSuccess("อัปเดตและเข้ารหัสรหัสผ่านพอร์ทัลเรียบร้อยแล้ว");
    },
    onError: (err: unknown) => {
      onError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถอัปเดตรหัสผ่านพอร์ทัลได้",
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
      setEnabled(false);
      setPortalUsername("");
      onError("");
      onSuccess("ล้างข้อมูลบัญชีพอร์ทัลที่บันทึกไว้แล้ว");
    },
    onError: (err: unknown) => {
      onError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถล้างข้อมูลบัญชีพอร์ทัลได้",
      );
    },
  });

  const hasSavedPassword = Boolean(autoSyncQuery.data?.has_password);
  const hasCredentials =
    Boolean(autoSyncQuery.data?.portal_username?.trim()) && hasSavedPassword;

  return (
    <>
      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Clock className="size-4 text-muted-foreground" />
            <span>ตั้งค่าซิงก์อัตโนมัติ</span>
          </CardTitle>
          <CardDescription className="text-xs">
            ซิงก์ข้อมูลจากพอร์ทัลโรงพยาบาลทั้งหมดอัตโนมัติตามกำหนดเวลาหรือสั่งทำงานทันที
          </CardDescription>
          <CardAction>
            <Badge variant={enabled ? "default" : "secondary"}>
              {enabled ? "เปิดใช้งาน" : "ปิดใช้งาน"}
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent className="space-y-4 p-4">
          <div className="flex items-center justify-between gap-4 rounded-md border border-border bg-muted/30 px-3 py-2.5">
            <div className="space-y-0.5">
              <Label
                htmlFor="auto-sync-enabled"
                className="text-xs font-medium"
              >
                เปิดใช้งานซิงก์อัตโนมัติตามรอบเวลา
              </Label>
              <p className="text-xs text-muted-foreground">
                ดึงคำขอใหม่จากทุกพอร์ทัลอัตโนมัติตามระยะเวลาที่กำหนด
              </p>
            </div>
            <Switch
              id="auto-sync-enabled"
              checked={enabled}
              onCheckedChange={setEnabled}
              disabled={autoSyncQuery.isLoading || saveMutation.isPending}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="auto-sync-username" className="text-xs">
                ชื่อผู้ใช้พอร์ทัล
              </Label>
              <Input
                id="auto-sync-username"
                type="text"
                autoComplete="off"
                placeholder="ระบุชื่อผู้ใช้พอร์ทัล"
                value={portalUsername}
                onChange={(e) => setPortalUsername(e.target.value)}
                disabled={autoSyncQuery.isLoading || saveMutation.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">รหัสผ่านพอร์ทัล</Label>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setModalPassword("");
                  setShowPassword(false);
                  setIsPasswordModalOpen(true);
                }}
                disabled={autoSyncQuery.isLoading || saveMutation.isPending}
                className="w-full justify-between font-normal"
              >
                <span className="flex items-center gap-2 truncate text-xs">
                  <KeyRound className="size-3.5 shrink-0 text-muted-foreground" />
                  <span
                    className={
                      hasSavedPassword
                        ? "font-mono text-foreground"
                        : "text-muted-foreground"
                    }
                  >
                    {hasSavedPassword ? "••••••••••••" : "ยังไม่ได้ตั้งค่า"}
                  </span>
                </span>
                <span className="text-xs font-medium text-primary">
                  {hasSavedPassword ? "เปลี่ยน" : "ตั้งค่า"}
                </span>
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="auto-sync-interval" className="text-xs">
                รอบเวลาซิงก์ (นาที, 5–1440)
              </Label>
              <Input
                id="auto-sync-interval"
                type="number"
                min={5}
                max={1440}
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(e.target.value)}
                disabled={autoSyncQuery.isLoading || saveMutation.isPending}
              />
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-border pt-3 sm:flex-row sm:items-center">
            <div className="text-xs text-muted-foreground">
              {autoSyncQuery.data?.last_run_at ? (
                <span>
                  ซิงก์อัตโนมัติล่าสุด:{" "}
                  <span className="font-mono text-foreground">
                    {formatThaiDateTime(autoSyncQuery.data.last_run_at)}
                  </span>
                </span>
              ) : (
                <span>ยังไม่มีประวัติซิงก์อัตโนมัติ</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => saveMutation.mutate()}
                disabled={
                  autoSyncQuery.isLoading ||
                  saveMutation.isPending ||
                  clearCredentialsMutation.isPending
                }
              >
                {saveMutation.isPending ? (
                  <Spinner className="mr-1.5" />
                ) : (
                  <Save data-icon="inline-start" />
                )}
                <span>บันทึกการตั้งค่า</span>
              </Button>

              {(hasSavedPassword ||
                Boolean(autoSyncQuery.data?.portal_username)) && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => clearCredentialsMutation.mutate()}
                  disabled={
                    isRunning ||
                    isTriggering ||
                    saveMutation.isPending ||
                    clearCredentialsMutation.isPending
                  }
                >
                  {clearCredentialsMutation.isPending && (
                    <Spinner className="mr-1.5" />
                  )}
                  <span>ล้างข้อมูลบัญชี</span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                onClick={onTriggerSync}
                disabled={
                  !hasCredentials ||
                  isRunning ||
                  isTriggering ||
                  saveMutation.isPending
                }
                title={
                  !hasCredentials
                    ? "กรุณาบันทึกชื่อผู้ใช้และรหัสผ่านพอร์ทัลก่อน"
                    : "สั่งซิงก์ข้อมูลทันที"
                }
              >
                {isTriggering ? (
                  <Spinner data-icon="inline-start" />
                ) : isRunning ? (
                  <RefreshCw
                    data-icon="inline-start"
                    className="animate-spin"
                  />
                ) : (
                  <Play data-icon="inline-start" />
                )}
                <span>{isRunning ? "กำลังซิงก์..." : "ซิงก์ทันที"}</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={isPasswordModalOpen}
        onOpenChange={(open) => {
          setIsPasswordModalOpen(open);
          if (!open) {
            setModalPassword("");
            setShowPassword(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {hasSavedPassword
                ? "เปลี่ยนรหัสผ่านพอร์ทัล"
                : "ตั้งค่ารหัสผ่านพอร์ทัล"}
            </DialogTitle>
            <DialogDescription>
              ระบุรหัสผ่านพอร์ทัลสำหรับ{" "}
              <span className="font-mono font-medium text-foreground">
                {portalUsername.trim() || "บัญชีพอร์ทัลของคุณ"}
              </span>{" "}
              โดยระบบจะเข้ารหัสก่อนจัดเก็บ
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              savePasswordMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="modal-portal-password" className="text-xs">
                รหัสผ่านพอร์ทัลใหม่
              </Label>
              <div className="relative">
                <Input
                  id="modal-portal-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  autoFocus
                  placeholder="ระบุรหัสผ่านพอร์ทัล"
                  value={modalPassword}
                  onChange={(e) => setModalPassword(e.target.value)}
                  disabled={savePasswordMutation.isPending}
                  className="pr-9"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                >
                  {showPassword ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </Button>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsPasswordModalOpen(false)}
                disabled={savePasswordMutation.isPending}
              >
                ยกเลิก
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!modalPassword || savePasswordMutation.isPending}
              >
                {savePasswordMutation.isPending ? (
                  <Spinner className="mr-1.5" />
                ) : (
                  <Save data-icon="inline-start" />
                )}
                <span>บันทึกรหัสผ่าน</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

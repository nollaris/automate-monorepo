"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import {
  settingsService,
  type DatabaseStats,
  type LogRetentionSettings,
} from "@/lib/api/settings";
import { logKeys, requestKeys, settingsKeys, syncKeys } from "@/lib/query-keys";
import { getRoleLabel } from "@/lib/display-labels";
import { cn } from "@repo/ui/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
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
import { Spinner } from "@repo/ui/components/spinner";
import { ChangePasswordForm } from "@/components/change-password-form";
import { LogRetentionCard } from "./log-retention-card";
import { StatusToast } from "@/components/status-toast";
import {
  AlertTriangle,
  Calendar,
  Database,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";

interface SettingsContentProps {
  initialStats?: DatabaseStats;
  initialRetention?: LogRetentionSettings;
}

export default function SettingsPage({
  initialStats,
  initialRetention,
}: SettingsContentProps = {}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const queryClient = useQueryClient();

  const [isClearRequestsOpen, setIsClearRequestsOpen] = useState(false);
  const [isClearLogsOpen, setIsClearLogsOpen] = useState(false);
  const [logsRetention, setLogsRetention] = useState<number | null>(30);
  const [isClearSyncOpen, setIsClearSyncOpen] = useState(false);
  const [isResetDbOpen, setIsResetDbOpen] = useState(false);
  const [resetConfirmInput, setResetConfirmInput] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const statsQuery = useQuery({
    queryKey: settingsKeys.dbStats(),
    queryFn: () => settingsService.getDbStats(),
    initialData: initialStats,
    enabled: isAdmin,
  });

  const stats = statsQuery.data ?? null;

  const clearRequestsMutation = useMutation({
    mutationFn: () => settingsService.clearRequests(),
    onSuccess: (res) => {
      setIsClearRequestsOpen(false);
      setActionError("");
      setActionSuccess(res.message || "ล้างข้อมูลคำขอทั้งหมดเรียบร้อยแล้ว");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: requestKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "ไม่สามารถล้างข้อมูลคำขอได้",
      );
    },
  });

  const clearLogsMutation = useMutation({
    mutationFn: (days?: number) => settingsService.clearLogs(days),
    onSuccess: (res) => {
      setIsClearLogsOpen(false);
      setActionError("");
      setActionSuccess(res.message || "ล้างบันทึกการใช้งานเรียบร้อยแล้ว");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: logKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "ไม่สามารถล้างบันทึกการใช้งานได้",
      );
    },
  });

  const clearSyncHistoryMutation = useMutation({
    mutationFn: () => settingsService.clearSyncHistory(),
    onSuccess: (res) => {
      setIsClearSyncOpen(false);
      setActionError("");
      setActionSuccess(res.message || "ล้างประวัติการซิงก์ข้อมูลเรียบร้อยแล้ว");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: syncKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถล้างประวัติการซิงก์ข้อมูลได้",
      );
    },
  });

  const resetDatabaseMutation = useMutation({
    mutationFn: () => settingsService.resetDatabase(),
    onSuccess: (res) => {
      setIsResetDbOpen(false);
      setResetConfirmInput("");
      setActionError("");
      setActionSuccess(res.message || "รีเซ็ตฐานข้อมูลเรียบร้อยแล้ว");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: requestKeys.all });
      queryClient.invalidateQueries({ queryKey: syncKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "ไม่สามารถรีเซ็ตฐานข้อมูลได้",
      );
    },
  });

  const actionLoading =
    clearRequestsMutation.isPending ||
    clearLogsMutation.isPending ||
    clearSyncHistoryMutation.isPending ||
    resetDatabaseMutation.isPending;

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">ตั้งค่าระบบ</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {isAdmin
            ? "ข้อมูลบัญชีผู้ใช้งาน การเปลี่ยนรหัสผ่าน และการบำรุงรักษาระบบ"
            : "จัดการข้อมูลบัญชีและความปลอดภัยของคุณ"}
        </p>
      </div>

      {isAdmin && actionError && (
        <StatusToast
          tone="error"
          message={actionError}
          onClose={() => setActionError("")}
        />
      )}

      {isAdmin && actionSuccess && (
        <StatusToast
          tone="success"
          message={actionSuccess}
          onClose={() => setActionSuccess("")}
        />
      )}

      <div className="space-y-4">
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4 text-muted-foreground" />
              <span>ข้อมูลบัญชี</span>
            </CardTitle>
            <CardDescription className="text-xs">
              รายละเอียดบัญชีที่กำลังเข้าใช้งาน
            </CardDescription>
          </CardHeader>
          <CardContent className="grid divide-y p-0 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">ชื่อผู้ใช้</span>
              <span className="font-mono font-medium text-foreground">
                {user?.username || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">ชื่อ-นามสกุล</span>
              <span className="block truncate font-medium text-foreground">
                {user?.full_name || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">บทบาท</span>
              <Badge variant="secondary">
                {user?.role ? getRoleLabel(user.role) : "—"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <ChangePasswordForm variant="section" />

        {isAdmin && (
          <LogRetentionCard
            stats={stats}
            initialRetention={initialRetention}
            onSuccess={(msg) => setActionSuccess(msg)}
            onError={(msg) => setActionError(msg)}
          />
        )}

        {isAdmin && (
          <Card>
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Database className="size-4 text-muted-foreground" />
                <span>การบำรุงรักษาระบบ</span>
              </CardTitle>
              <CardDescription className="text-xs">
                ล้างข้อมูลและรีเซ็ตฐานข้อมูลของระบบ
              </CardDescription>
              <CardAction>
                <Badge variant="outline">
                  ผู้ดูแลระบบ
                </Badge>
              </CardAction>
            </CardHeader>

            <CardContent className="divide-y p-0">
              <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold">
                    ล้างข้อมูลคำขอทั้งหมด
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    ลบรายการคำขอเปิดสิทธิ์ทั้งหมดที่นำเข้าหรือซิงก์มาออกจากฐานข้อมูลอย่างถาวร
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsClearRequestsOpen(true)}
                  className="shrink-0 self-start sm:self-auto"
                >
                  <Trash2 data-icon="inline-start" />
                  <span>
                    ล้างข้อมูล ({stats?.requests_count.toLocaleString("th-TH") ?? 0})
                  </span>
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold">ล้างบันทึกการใช้งาน</h3>
                  <p className="text-xs text-muted-foreground">
                    ลบบันทึกการใช้งานเก่าตามช่วงเวลาที่กำหนด (30 วัน, 90 วัน
                    หรือล้างทั้งหมด)
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsClearLogsOpen(true)}
                  className="shrink-0 self-start sm:self-auto"
                >
                  <Calendar data-icon="inline-start" />
                  <span>
                    ล้างประวัติ ({stats?.logs_count.toLocaleString("th-TH") ?? 0})
                  </span>
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold">ล้างประวัติการซิงก์</h3>
                  <p className="text-xs text-muted-foreground">
                    ล้างประวัติการทำงานซิงก์ข้อมูลโดยไม่ลบรายการคำขอที่นำเข้าแล้ว
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsClearSyncOpen(true)}
                  className="shrink-0 self-start sm:self-auto"
                >
                  <RefreshCw data-icon="inline-start" />
                  <span>
                    ล้างประวัติ (
                    {stats?.sync_history_count.toLocaleString("th-TH") ?? 0})
                  </span>
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-3 bg-destructive/5 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold text-destructive">
                    รีเซ็ตฐานข้อมูลเริ่มต้น
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    ล้างคำขอและประวัติการซิงก์ทั้งหมดกลับเป็นค่าเริ่มต้น
                    (บัญชีผู้ดูแลระบบและบันทึกการใช้งานจะยังคงอยู่)
                  </p>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setResetConfirmInput("");
                    setIsResetDbOpen(true);
                  }}
                  className="shrink-0 self-start sm:self-auto"
                >
                  <AlertTriangle data-icon="inline-start" />
                  <span>รีเซ็ตฐานข้อมูล</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {isAdmin && (
        <>
          <Dialog
            open={isClearRequestsOpen}
            onOpenChange={(open) => {
              if (!open && !actionLoading) setIsClearRequestsOpen(false);
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>ล้างข้อมูลคำขอทั้งหมด</DialogTitle>
                <DialogDescription>
                  การดำเนินการนี้จะลบรายการคำขอเปิดสิทธิ์ทั้งหมดอย่างถาวร
                </DialogDescription>
              </DialogHeader>
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>
                  ต้องการลบคำขอทั้งหมด{" "}
                  {stats?.requests_count.toLocaleString("th-TH") ?? 0} รายการหรือไม่?
                </AlertTitle>
                <AlertDescription>
                  การดำเนินการนี้ไม่สามารถย้อนกลับได้
                </AlertDescription>
              </Alert>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionLoading}
                  onClick={() => setIsClearRequestsOpen(false)}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={clearRequestsMutation.isPending}
                  onClick={() => clearRequestsMutation.mutate()}
                >
                  {clearRequestsMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  ยืนยันลบทั้งหมด
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog
            open={isClearLogsOpen}
            onOpenChange={(open) => {
              if (!open && !actionLoading) setIsClearLogsOpen(false);
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>ล้างบันทึกการใช้งาน</DialogTitle>
                <DialogDescription>
                  เลือกระยะเวลาจัดเก็บสำหรับบันทึกความปลอดภัยและกิจกรรมของระบบ
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                {[
                  {
                    days: 30,
                    label: "เก็บข้อมูล 30 วันล่าสุด",
                    desc: "ลบข้อมูลที่เก่ากว่า 1 เดือน",
                  },
                  {
                    days: 90,
                    label: "เก็บข้อมูล 90 วันล่าสุด",
                    desc: "ลบข้อมูลที่เก่ากว่า 1 ไตรมาส",
                  },
                  {
                    days: null,
                    label: `ลบบันทึกทั้งหมด (${stats?.logs_count.toLocaleString("th-TH") ?? 0} รายการ)`,
                    desc: "ล้างบันทึกการใช้งานทั้งหมด",
                  },
                ].map((opt, idx) => {
                  const isSelected = logsRetention === opt.days;
                  return (
                    <label
                      key={idx}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition",
                        isSelected
                          ? opt.days === null
                            ? "border-destructive bg-destructive/10 text-destructive"
                            : "border-primary bg-muted/60 font-medium"
                          : "border-border hover:bg-muted/40",
                      )}
                    >
                      <input
                        type="radio"
                        name="log_retention"
                        checked={isSelected}
                        onChange={() => setLogsRetention(opt.days)}
                        className={
                          opt.days === null
                            ? "accent-destructive"
                            : "accent-primary"
                        }
                      />
                      <div>
                        <span className="block font-medium">{opt.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {opt.desc}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionLoading}
                  onClick={() => setIsClearLogsOpen(false)}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="button"
                  variant={logsRetention === null ? "destructive" : "default"}
                  disabled={clearLogsMutation.isPending}
                  onClick={() =>
                    clearLogsMutation.mutate(logsRetention ?? undefined)
                  }
                >
                  {clearLogsMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  ล้างรายการที่เลือก
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog
            open={isClearSyncOpen}
            onOpenChange={(open) => {
              if (!open && !actionLoading) setIsClearSyncOpen(false);
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>ล้างประวัติการซิงก์</DialogTitle>
                <DialogDescription>
                  ต้องการล้างประวัติการซิงก์ข้อมูลทั้งหมด{" "}
                  {stats?.sync_history_count.toLocaleString("th-TH") ?? 0}{" "}
                  รายการหรือไม่ ข้อมูลคำขอที่มีอยู่จะไม่ถูกลบ
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionLoading}
                  onClick={() => setIsClearSyncOpen(false)}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="button"
                  disabled={clearSyncHistoryMutation.isPending}
                  onClick={() => clearSyncHistoryMutation.mutate()}
                >
                  {clearSyncHistoryMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  ยืนยันล้างประวัติ
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog
            open={isResetDbOpen}
            onOpenChange={(open) => {
              if (!open && !actionLoading) setIsResetDbOpen(false);
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>ยืนยันการรีเซ็ตฐานข้อมูล</DialogTitle>
                <DialogDescription>
                  กรอกคำยืนยันด้านล่างเพื่อล้างข้อมูลคำขอและประวัติการซิงก์ทั้งหมด
                </DialogDescription>
              </DialogHeader>
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>การดำเนินการที่มีผลกระทบสูง</AlertTitle>
                <AlertDescription>
                  ระบบจะลบข้อมูลคำขอและประวัติการซิงก์ทั้งหมด
                  โดยบัญชีผู้ใช้งานและบันทึกการใช้งานจะยังคงอยู่
                </AlertDescription>
              </Alert>
              <Input
                type="text"
                value={resetConfirmInput}
                onChange={(e) => setResetConfirmInput(e.target.value)}
                placeholder="RESET"
                aria-label="กรอกคำยืนยันเพื่อรีเซ็ต"
                className="font-mono"
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionLoading}
                  onClick={() => setIsResetDbOpen(false)}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={
                    resetDatabaseMutation.isPending ||
                    resetConfirmInput.trim().toUpperCase() !== "RESET"
                  }
                  onClick={() => resetDatabaseMutation.mutate()}
                >
                  {resetDatabaseMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  ยืนยันรีเซ็ตฐานข้อมูล
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

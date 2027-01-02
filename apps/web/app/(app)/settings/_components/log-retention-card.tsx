"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import {
  settingsService,
  type DatabaseStats,
  type LogRetentionSettings,
  type LogRetentionUpdatePayload,
} from "@/lib/api/settings";
import { logKeys, settingsKeys, syncKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
import { Clock, Play, Save, ShieldCheck } from "lucide-react";

interface LogRetentionCardProps {
  stats: DatabaseStats | null;
  initialRetention?: LogRetentionSettings;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const DEFAULT_FORM: LogRetentionUpdatePayload = {
  auto_clear_enabled: true,
  clear_interval_hours: 24,
  audit_retention_days: 90,
  audit_max_records: 50000,
  sync_retention_days: 30,
  sync_max_records: 1000,
  session_retention_days: 7,
};

function clampInt(raw: string, min: number, max: number, fallback: number) {
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function LogRetentionCard({
  stats,
  initialRetention,
  onSuccess,
  onError,
}: LogRetentionCardProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<LogRetentionUpdatePayload>(() =>
    initialRetention
      ? {
          auto_clear_enabled: initialRetention.auto_clear_enabled,
          clear_interval_hours: initialRetention.clear_interval_hours,
          audit_retention_days: initialRetention.audit_retention_days,
          audit_max_records: initialRetention.audit_max_records,
          sync_retention_days: initialRetention.sync_retention_days,
          sync_max_records: initialRetention.sync_max_records,
          session_retention_days: initialRetention.session_retention_days,
        }
      : DEFAULT_FORM,
  );

  const retentionQuery = useQuery({
    queryKey: settingsKeys.logRetention(),
    queryFn: () => settingsService.getLogRetentionSettings(),
    initialData: initialRetention,
  });

  const cfg = retentionQuery.data;
  const limits = cfg?.limits;

  useEffect(() => {
    if (!cfg) return;
    setForm({
      auto_clear_enabled: cfg.auto_clear_enabled,
      clear_interval_hours: cfg.clear_interval_hours,
      audit_retention_days: cfg.audit_retention_days,
      audit_max_records: cfg.audit_max_records,
      sync_retention_days: cfg.sync_retention_days,
      sync_max_records: cfg.sync_max_records,
      session_retention_days: cfg.session_retention_days,
    });
  }, [cfg]);

  const saveMutation = useMutation({
    mutationFn: (payload: LogRetentionUpdatePayload) =>
      settingsService.updateLogRetentionSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(settingsKeys.logRetention(), updated);
      onError("");
      onSuccess("บันทึกนโยบายการจัดเก็บและล้างข้อมูลอัตโนมัติแล้ว");
    },
    onError: (err: unknown) => {
      onError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกการตั้งค่าการจัดเก็บข้อมูลได้",
      );
    },
  });

  const runCleanupMutation = useMutation({
    mutationFn: () => settingsService.runLogRetentionCleanup(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: settingsKeys.logRetention() });
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: logKeys.all });
      queryClient.invalidateQueries({ queryKey: syncKeys.all });
      onError("");
      onSuccess(
        `ล้างข้อมูลเสร็จสิ้น ลบแล้ว ${res.total_deleted.toLocaleString("th-TH")} รายการ`,
      );
    },
    onError: (err: unknown) => {
      onError(
        err instanceof Error ? err.message : "ไม่สามารถรันการล้างข้อมูลได้",
      );
    },
  });

  const isBusy =
    retentionQuery.isLoading ||
    saveMutation.isPending ||
    runCleanupMutation.isPending;

  const isDirty =
    !!cfg &&
    (form.auto_clear_enabled !== cfg.auto_clear_enabled ||
      form.clear_interval_hours !== cfg.clear_interval_hours ||
      form.audit_retention_days !== cfg.audit_retention_days ||
      form.audit_max_records !== cfg.audit_max_records ||
      form.sync_retention_days !== cfg.sync_retention_days ||
      form.sync_max_records !== cfg.sync_max_records ||
      form.session_retention_days !== cfg.session_retention_days);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate(form);
  };

  const intervalRange = limits?.clear_interval_hours ?? { min: 1, max: 168 };
  const auditDaysRange = limits?.audit_retention_days ?? { min: 1, max: 365 };
  const auditMaxRange = limits?.audit_max_records ?? { min: 100, max: 500000 };
  const syncDaysRange = limits?.sync_retention_days ?? { min: 1, max: 365 };
  const syncMaxRange = limits?.sync_max_records ?? { min: 50, max: 50000 };
  const sessionDaysRange = limits?.session_retention_days ?? {
    min: 1,
    max: 90,
  };

  return (
    <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-4">
        <div className="space-y-0.5">
          <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
            <ShieldCheck className="size-4 text-muted-foreground" />
            <span>นโยบายจัดเก็บและล้างข้อมูลอัตโนมัติ</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            กำหนดขีดจำกัดการเก็บข้อมูลและล้างประวัติเก่าของบันทึกการใช้งาน
            ประวัติการซิงก์ และเซสชันที่หมดอายุอัตโนมัติ
          </p>
        </div>
        <Badge variant={form.auto_clear_enabled ? "default" : "secondary"}>
          {form.auto_clear_enabled ? "เปิดล้างอัตโนมัติ" : "ปิดล้างอัตโนมัติ"}
        </Badge>
      </div>

      <div>
        <form onSubmit={handleSubmit} className="divide-y">
          {/* Auto-clear schedule */}
          <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Switch
                id="auto-clear-enabled"
                checked={form.auto_clear_enabled}
                disabled={isBusy}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, auto_clear_enabled: checked }))
                }
              />
              <div className="space-y-0.5">
                <Label
                  htmlFor="auto-clear-enabled"
                  className="text-xs font-semibold"
                >
                  ล้างข้อมูลอัตโนมัติเบื้องหลัง
                </Label>
                <p className="text-xs text-muted-foreground">
                  ลบบันทึกการใช้งาน ประวัติการซิงก์
                  และเซสชันที่หมดอายุหรือถูกเพิกถอนเป็นระยะโดยอัตโนมัติ
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="clear-interval-hours"
                  className="text-xs text-muted-foreground"
                >
                  ทุกๆ
                </Label>
                <Input
                  id="clear-interval-hours"
                  type="number"
                  min={intervalRange.min}
                  max={intervalRange.max}
                  disabled={isBusy}
                  value={form.clear_interval_hours}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      clear_interval_hours: clampInt(
                        e.target.value,
                        intervalRange.min,
                        intervalRange.max,
                        prev.clear_interval_hours,
                      ),
                    }))
                  }
                  className="h-8 w-20 font-mono text-xs"
                />
                <span className="text-xs text-muted-foreground">
                  ชม. (สูงสุด {intervalRange.max})
                </span>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={() => runCleanupMutation.mutate()}
              >
                {runCleanupMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Play data-icon="inline-start" />
                )}
                <span>ล้างข้อมูลทันที</span>
              </Button>
            </div>
          </div>

          {/* Audit Logs Retention */}
          <div className="grid gap-3 p-4 sm:grid-cols-3 sm:items-center">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold">บันทึกการใช้งาน</h3>
                <Badge variant="outline" className="font-mono text-xs">
                  {stats?.logs_count.toLocaleString("th-TH") ?? 0} รายการ
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                เก็บได้สูงสุด {auditDaysRange.max} วัน และไม่เกิน{" "}
                {auditMaxRange.max.toLocaleString("th-TH")} รายการ
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-retention-days" className="text-xs">
                ระยะเวลาเก็บ (วัน, สูงสุด {auditDaysRange.max})
              </Label>
              <Input
                id="audit-retention-days"
                type="number"
                min={auditDaysRange.min}
                max={auditDaysRange.max}
                disabled={isBusy}
                value={form.audit_retention_days}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    audit_retention_days: clampInt(
                      e.target.value,
                      auditDaysRange.min,
                      auditDaysRange.max,
                      prev.audit_retention_days,
                    ),
                  }))
                }
                className="h-8 font-mono text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-max-records" className="text-xs">
                จำนวนสูงสุด (สูงสุด {auditMaxRange.max.toLocaleString("th-TH")})
              </Label>
              <Input
                id="audit-max-records"
                type="number"
                min={auditMaxRange.min}
                max={auditMaxRange.max}
                disabled={isBusy}
                value={form.audit_max_records}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    audit_max_records: clampInt(
                      e.target.value,
                      auditMaxRange.min,
                      auditMaxRange.max,
                      prev.audit_max_records,
                    ),
                  }))
                }
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>

          {/* Sync History Retention */}
          <div className="grid gap-3 p-4 sm:grid-cols-3 sm:items-center">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold">ประวัติการซิงก์</h3>
                <Badge variant="outline" className="font-mono text-xs">
                  {stats?.sync_history_count.toLocaleString("th-TH") ?? 0} รายการ
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                เก็บได้สูงสุด {syncDaysRange.max} วัน และไม่เกิน{" "}
                {syncMaxRange.max.toLocaleString("th-TH")} รอบ (ไม่ลบงานที่กำลังทำงาน)
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="sync-retention-days" className="text-xs">
                ระยะเวลาเก็บ (วัน, สูงสุด {syncDaysRange.max})
              </Label>
              <Input
                id="sync-retention-days"
                type="number"
                min={syncDaysRange.min}
                max={syncDaysRange.max}
                disabled={isBusy}
                value={form.sync_retention_days}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    sync_retention_days: clampInt(
                      e.target.value,
                      syncDaysRange.min,
                      syncDaysRange.max,
                      prev.sync_retention_days,
                    ),
                  }))
                }
                className="h-8 font-mono text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="sync-max-records" className="text-xs">
                จำนวนสูงสุด (สูงสุด {syncMaxRange.max.toLocaleString("th-TH")})
              </Label>
              <Input
                id="sync-max-records"
                type="number"
                min={syncMaxRange.min}
                max={syncMaxRange.max}
                disabled={isBusy}
                value={form.sync_max_records}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    sync_max_records: clampInt(
                      e.target.value,
                      syncMaxRange.min,
                      syncMaxRange.max,
                      prev.sync_max_records,
                    ),
                  }))
                }
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>

          {/* Sessions & Refresh Tokens Retention */}
          <div className="grid gap-3 p-4 sm:grid-cols-3 sm:items-center">
            <div className="space-y-0.5 sm:col-span-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold">
                  เซสชันที่หมดอายุหรือถูกยกเลิก
                </h3>
                <Badge variant="outline" className="font-mono text-xs">
                  {stats?.sessions_count.toLocaleString("th-TH") ?? 0} รายการ
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                ลบเซสชันและรหัสยืนยันตัวตนที่หมดอายุหรือถูกเพิกถอนที่เก่ากว่าระยะเวลาที่กำหนดอัตโนมัติ
                (เซสชันที่ใช้งานอยู่จะไม่ถูกลบ)
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="session-retention-days" className="text-xs">
                ระยะเวลาเก็บ (วัน, สูงสุด {sessionDaysRange.max})
              </Label>
              <Input
                id="session-retention-days"
                type="number"
                min={sessionDaysRange.min}
                max={sessionDaysRange.max}
                disabled={isBusy}
                value={form.session_retention_days}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    session_retention_days: clampInt(
                      e.target.value,
                      sessionDaysRange.min,
                      sessionDaysRange.max,
                      prev.session_retention_days,
                    ),
                  }))
                }
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>

          {/* Footer: last cleanup info + save */}
          <div className="flex flex-col justify-between gap-3 bg-muted/20 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="size-3.5 shrink-0" />
              <span>
                ล้างข้อมูลล่าสุด:{" "}
                <strong className="font-medium text-foreground">
                  {cfg?.last_cleared_at
                    ? formatThaiDateTime(cfg.last_cleared_at)
                    : "ยังไม่เคยทำงาน"}
                </strong>
                {cfg?.last_clear_summary &&
                  ` (ลบออก ${cfg.last_clear_summary.total_deleted.toLocaleString("th-TH")} รายการ)`}
              </span>
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={isBusy || !isDirty}
              className="self-start sm:self-auto"
            >
              {saveMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Save data-icon="inline-start" />
              )}
              <span>บันทึกนโยบายการจัดเก็บ</span>
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { Label } from "@repo/ui/components/label";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import {
  settingsService,
  type DatabaseStats,
  type LogRetentionUpdatePayload,
} from "@/lib/api/settings";
import { logKeys, settingsKeys, syncKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
import { Clock, Play, Save, ShieldCheck } from "lucide-react";

interface LogRetentionCardProps {
  stats: DatabaseStats | null;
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
  onSuccess,
  onError,
}: LogRetentionCardProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<LogRetentionUpdatePayload>(DEFAULT_FORM);

  const retentionQuery = useQuery({
    queryKey: settingsKeys.logRetention(),
    queryFn: () => settingsService.getLogRetentionSettings(),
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
      onSuccess("Log retention and auto-cleanup settings saved.");
    },
    onError: (err: unknown) => {
      onError(
        err instanceof Error
          ? err.message
          : "Failed to save log retention settings",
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
        `Cleanup completed: removed ${res.total_deleted.toLocaleString()} records (Audit: ${res.audit_deleted.toLocaleString()}, Sync: ${res.sync_deleted.toLocaleString()}, Sessions: ${res.sessions_deleted.toLocaleString()}, Tokens: ${res.refresh_tokens_deleted.toLocaleString()}).`,
      );
    },
    onError: (err: unknown) => {
      onError(
        err instanceof Error
          ? err.message
          : "Failed to run log retention cleanup",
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
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 text-sm">
          <ShieldCheck className="size-4 text-muted-foreground" />
          <span>Log Retention &amp; Auto Cleanup</span>
        </CardTitle>
        <CardDescription>
          Configure maximum retention limits and automatic cleanup for logs,
          sync history, and expired sessions to prevent database growth
        </CardDescription>
        <CardAction>
          <Badge variant={form.auto_clear_enabled ? "default" : "secondary"}>
            {form.auto_clear_enabled ? "Auto Clear On" : "Auto Clear Off"}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="p-0">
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
                  Automatic Background Cleanup
                </Label>
                <p className="text-xs text-muted-foreground">
                  Periodically prunes old audit logs, sync history, and expired
                  or revoked user sessions.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="clear-interval-hours"
                  className="text-xs text-muted-foreground"
                >
                  Every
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
                  hrs (max {intervalRange.max})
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
                <span>Run Cleanup Now</span>
              </Button>
            </div>
          </div>

          {/* Audit Logs Retention */}
          <div className="grid gap-3 p-4 sm:grid-cols-3 sm:items-center">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold">Audit Logs</h3>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {stats?.logs_count.toLocaleString() ?? 0} rows
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Keep up to {auditDaysRange.max} days and at most{" "}
                {auditMaxRange.max.toLocaleString()} records.
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-retention-days" className="text-xs">
                Retention (days, max {auditDaysRange.max})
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
                Max records (max {auditMaxRange.max.toLocaleString()})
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
                <h3 className="text-xs font-semibold">Sync History</h3>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {stats?.sync_history_count.toLocaleString() ?? 0} rows
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Keep up to {syncDaysRange.max} days and at most{" "}
                {syncMaxRange.max.toLocaleString()} runs (active jobs kept).
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="sync-retention-days" className="text-xs">
                Retention (days, max {syncDaysRange.max})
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
                Max records (max {syncMaxRange.max.toLocaleString()})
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
                  Expired &amp; Revoked Sessions
                </h3>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {stats?.sessions_count.toLocaleString() ?? 0} sessions
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Automatically removes expired or revoked user sessions and
                refresh tokens older than the retention window (active sessions
                are never removed).
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="session-retention-days" className="text-xs">
                Retention (days, max {sessionDaysRange.max})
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
                Last cleanup:{" "}
                <strong className="font-medium text-foreground">
                  {cfg?.last_cleared_at
                    ? formatThaiDateTime(cfg.last_cleared_at)
                    : "Never"}
                </strong>
                {cfg?.last_clear_summary &&
                  ` (${cfg.last_clear_summary.total_deleted.toLocaleString()} removed)`}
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
              <span>Save Retention Policy</span>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { settingsService } from "@/lib/api";
import { logKeys, requestKeys, settingsKeys, syncKeys } from "@/lib/query-keys";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { AppDialog } from "@/components/app-dialog";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertTriangle,
  Calendar,
  Database,
  FileText,
  HardDrive,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";

export function SettingsView() {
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
    enabled: isAdmin,
  });

  const stats = statsQuery.data ?? null;
  const loading = statsQuery.isLoading || statsQuery.isFetching;

  const clearRequestsMutation = useMutation({
    mutationFn: () => settingsService.clearRequests(),
    onSuccess: (res) => {
      setIsClearRequestsOpen(false);
      setActionError("");
      setActionSuccess(res.message || "All user requests cleared successfully.");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: requestKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to clear requests",
      );
    },
  });

  const clearLogsMutation = useMutation({
    mutationFn: (days?: number) => settingsService.clearLogs(days),
    onSuccess: (res) => {
      setIsClearLogsOpen(false);
      setActionError("");
      setActionSuccess(res.message || "Audit logs cleared successfully.");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: logKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to clear audit logs",
      );
    },
  });

  const clearSyncHistoryMutation = useMutation({
    mutationFn: () => settingsService.clearSyncHistory(),
    onSuccess: (res) => {
      setIsClearSyncOpen(false);
      setActionError("");
      setActionSuccess(res.message || "Sync history cleared successfully.");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: syncKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to clear sync history",
      );
    },
  });

  const resetDatabaseMutation = useMutation({
    mutationFn: () => settingsService.resetDatabase(),
    onSuccess: (res) => {
      setIsResetDbOpen(false);
      setResetConfirmInput("");
      setActionError("");
      setActionSuccess(res.message || "Database reset successfully.");
      queryClient.invalidateQueries({ queryKey: settingsKeys.dbStats() });
      queryClient.invalidateQueries({ queryKey: requestKeys.all });
      queryClient.invalidateQueries({ queryKey: syncKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to reset database",
      );
    },
  });

  const actionLoading =
    clearRequestsMutation.isPending ||
    clearLogsMutation.isPending ||
    clearSyncHistoryMutation.isPending ||
    resetDatabaseMutation.isPending;

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (!isAdmin) {
    return (
      <Card className="py-0 shadow-xs max-w-md mx-auto my-12">
        <CardContent className="p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-destructive mx-auto mb-2" />
          <h2 className="text-sm font-semibold text-foreground">
            Access restricted
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Database maintenance and system settings require administrator
            privileges.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4 w-full">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
        <div>
          <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            System Settings
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Database maintenance, storage telemetry, and log retention
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => statsQuery.refetch()}
          disabled={loading}
          className="gap-1.5 self-start sm:self-auto"
        >
          <RotateCcw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
          />
          <span>Refresh stats</span>
        </Button>
      </div>

      {(statsQuery.isError || actionError) && (
        <StatusAlert
          tone="error"
          message={
            actionError ||
            (statsQuery.error instanceof Error
              ? statsQuery.error.message
              : "Failed to load database stats")
          }
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      {actionSuccess && (
        <StatusAlert
          tone="success"
          message={actionSuccess}
          onClose={() => setActionSuccess("")}
        />
      )}

      {/* Database Diagnostic KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="py-0 shadow-xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-ad-blue-surface text-primary flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                Access Requests
              </p>
              {loading ? (
                <Skeleton className="h-5 w-14 mt-1" />
              ) : (
                <h3 className="text-base sm:text-lg font-semibold font-mono text-foreground mt-0.5">
                  {stats?.requests_count.toLocaleString() ?? "—"}
                </h3>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="py-0 shadow-xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-done-surface text-done flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                Audit Logs
              </p>
              {loading ? (
                <Skeleton className="h-5 w-14 mt-1" />
              ) : (
                <h3 className="text-base sm:text-lg font-semibold font-mono text-foreground mt-0.5">
                  {stats?.logs_count.toLocaleString() ?? "—"}
                </h3>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="py-0 shadow-xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-mail-violet-surface text-mail-violet flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                Sync History
              </p>
              {loading ? (
                <Skeleton className="h-5 w-14 mt-1" />
              ) : (
                <h3 className="text-base sm:text-lg font-semibold font-mono text-foreground mt-0.5">
                  {stats?.sync_history_count.toLocaleString() ?? "—"}
                </h3>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="py-0 shadow-xs">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-pending-surface text-pending flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                System Users
              </p>
              {loading ? (
                <Skeleton className="h-5 w-14 mt-1" />
              ) : (
                <h3 className="text-base sm:text-lg font-semibold font-mono text-foreground mt-0.5">
                  {stats?.users_count.toLocaleString() ?? "—"}
                </h3>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="py-0 shadow-xs col-span-2 lg:col-span-1">
          <CardContent className="p-3.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">
                DB Size
              </p>
              {loading ? (
                <Skeleton className="h-5 w-16 mt-1" />
              ) : (
                <h3 className="text-base sm:text-lg font-semibold font-mono text-foreground mt-0.5 truncate">
                  {stats ? formatBytes(stats.db_size_bytes) : "—"}
                </h3>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Danger Zone Operations */}
      <Card className="py-0 shadow-xs overflow-hidden gap-0">
        <CardHeader className="px-4 py-3 border-b border-border flex flex-row items-center justify-between bg-background/60 space-y-0">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-destructive" />
            <CardTitle className="text-xs sm:text-sm font-semibold text-foreground">
              Controlled Operations & Danger Zone
            </CardTitle>
          </div>
          <span className="text-[11px] text-muted-foreground font-mono">
            Admin authorization required
          </span>
        </CardHeader>

        <div className="divide-y divide-border/70">
          {/* Action 1: Clear All Requests */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-2 border-l-destructive hover:bg-muted/30 transition">
            <div className="space-y-0.5 max-w-prose">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-foreground">
                  Clear Access Requests
                </h3>
                <StatusBadge tone="destructive" className="text-[10px] font-mono">
                  Destructive
                </StatusBadge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Permanently removes all imported and synchronized access request
                entries from the database. Recorded in audit log.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsClearRequestsOpen(true)}
              className="text-destructive hover:bg-destructive/10 border-destructive/30 self-start sm:self-auto shrink-0 gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear ({stats?.requests_count.toLocaleString() ?? 0})</span>
            </Button>
          </div>

          {/* Action 2: Clean Audit Logs */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-2 border-l-pending hover:bg-muted/30 transition">
            <div className="space-y-0.5 max-w-prose">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-foreground">
                  Prune Audit Logs
                </h3>
                <StatusBadge tone="pending" className="text-[10px] font-mono">
                  Maintenance
                </StatusBadge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Prune old audit records by retention window (30 days, 90 days,
                or complete wipe) to optimize database storage.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsClearLogsOpen(true)}
              className="text-pending hover:bg-pending/10 border-pending/30 self-start sm:self-auto shrink-0 gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Prune ({stats?.logs_count.toLocaleString() ?? 0})</span>
            </Button>
          </div>

          {/* Action 3: Clean Sync History */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-2 border-l-mail-violet hover:bg-muted/30 transition">
            <div className="space-y-0.5 max-w-prose">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-foreground">
                  Clear Sync History
                </h3>
                <StatusBadge tone="mailbox" className="text-[10px] font-mono">
                  Maintenance
                </StatusBadge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Clears crawler execution history runs and logged status messages
                without removing ingested access requests.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsClearSyncOpen(true)}
              className="text-mail-violet hover:bg-mail-violet/10 border-mail-violet/30 self-start sm:self-auto shrink-0 gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                Clear history ({stats?.sync_history_count.toLocaleString() ?? 0})
              </span>
            </Button>
          </div>

          {/* Action 4: Full Database Reset */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-2 border-l-destructive bg-destructive-surface/40 hover:bg-destructive-surface/60 transition">
            <div className="space-y-0.5 max-w-prose">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-destructive">
                  Factory Database Reset
                </h3>
                <StatusBadge tone="destructive" className="text-[10px] font-mono">
                  High Impact
                </StatusBadge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Resets requests and sync histories to zero. Administrator
                accounts and security audit logs are preserved. Requires typed
                confirmation.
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
              className="self-start sm:self-auto shrink-0 gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Reset database</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* System Technical Specifications */}
      <Card className="py-0 shadow-xs">
        <CardContent className="p-4">
          <h3 className="text-xs sm:text-sm font-semibold text-foreground mb-2.5">
            System & Storage Specification
          </h3>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-2.5 rounded-md bg-background border border-border">
              <dt className="text-[11px] text-muted-foreground font-medium">
                Database Engine
              </dt>
              <dd className="font-mono font-semibold text-foreground mt-0.5">
                PostgreSQL (psycopg v3)
              </dd>
            </div>
            <div className="p-2.5 rounded-md bg-background border border-border">
              <dt className="text-[11px] text-muted-foreground font-medium">
                Database DSN
              </dt>
              <dd
                className="font-mono text-foreground mt-0.5 truncate"
                title={stats?.db_dsn || "postgresql://***"}
              >
                {stats?.db_dsn || "postgresql://***"}
              </dd>
            </div>
            <div className="p-2.5 rounded-md bg-background border border-border">
              <dt className="text-[11px] text-muted-foreground font-medium">
                Architecture Contract
              </dt>
              <dd className="font-mono text-foreground mt-0.5">
                FastAPI OpenAPI 3.1 Envelope
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* MODAL: Clear Requests Confirmation */}
      <AppDialog
        open={isClearRequestsOpen}
        onOpenChange={(open) => {
          if (!open && !actionLoading) setIsClearRequestsOpen(false);
        }}
        preventDismiss={actionLoading}
        title="Clear Access Requests"
        maxWidth="md"
      >
        <div className="space-y-3.5 text-xs">
          <div className="p-3 rounded-md bg-destructive-surface border border-destructive/30 text-destructive flex gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-xs text-foreground">
                Delete all {stats?.requests_count.toLocaleString() ?? 0} request
                records?
              </p>
              <p className="mt-1 leading-relaxed">
                This will delete all employee access requests from the database.
                This action cannot be reversed.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={actionLoading}
              onClick={() => setIsClearRequestsOpen(false)}
            >
              Cancel
            </Button>
            <LoadingButton
              type="button"
              variant="destructive"
              size="sm"
              isLoading={clearRequestsMutation.isPending}
              loadingText="Clearing..."
              onClick={() => clearRequestsMutation.mutate()}
            >
              Confirm delete all
            </LoadingButton>
          </div>
        </div>
      </AppDialog>

      {/* MODAL: Clean Audit Logs */}
      <AppDialog
        open={isClearLogsOpen}
        onOpenChange={(open) => {
          if (!open && !actionLoading) setIsClearLogsOpen(false);
        }}
        preventDismiss={actionLoading}
        title="Prune Audit Logs"
        maxWidth="md"
      >
        <div className="space-y-3.5 text-xs">
          <p className="text-xs text-muted-foreground">
            Select the retention period for security and activity audit logs:
          </p>

          <div className="space-y-1.5">
            {[
              {
                days: 30,
                label: "Keep recent 30 days",
                desc: "Prune records older than 1 month",
              },
              {
                days: 90,
                label: "Keep recent 90 days",
                desc: "Prune records older than 1 quarter",
              },
              {
                days: null,
                label: `Delete ALL logs (${stats?.logs_count.toLocaleString() ?? 0} records)`,
                desc: "Complete audit wipe",
              },
            ].map((opt, idx) => {
              const isSelected = logsRetention === opt.days;
              return (
                <label
                  key={idx}
                  className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs transition cursor-pointer ${
                    isSelected
                      ? opt.days === null
                        ? "border-destructive bg-destructive-surface text-destructive"
                        : "border-primary bg-primary/10 text-foreground font-semibold"
                      : "border-border hover:bg-muted text-foreground"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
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
                      <span className="text-[11px] text-muted-foreground block">
                        {opt.desc}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={actionLoading}
              onClick={() => setIsClearLogsOpen(false)}
            >
              Cancel
            </Button>
            <LoadingButton
              type="button"
              variant={logsRetention === null ? "destructive" : "default"}
              size="sm"
              isLoading={clearLogsMutation.isPending}
              loadingText="Processing..."
              onClick={() =>
                clearLogsMutation.mutate(logsRetention ?? undefined)
              }
            >
              Prune selected logs
            </LoadingButton>
          </div>
        </div>
      </AppDialog>

      {/* MODAL: Clear Sync History */}
      <AppDialog
        open={isClearSyncOpen}
        onOpenChange={(open) => {
          if (!open && !actionLoading) setIsClearSyncOpen(false);
        }}
        preventDismiss={actionLoading}
        title="Clear Sync History"
        maxWidth="md"
      >
        <div className="space-y-3.5 text-xs">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Are you sure you want to clear all{" "}
            {stats?.sync_history_count.toLocaleString() ?? 0} sync execution
            logs? This will wipe past crawler run entries from the history
            table. Active requests will remain untouched.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={actionLoading}
              onClick={() => setIsClearSyncOpen(false)}
            >
              Cancel
            </Button>
            <LoadingButton
              type="button"
              variant="default"
              size="sm"
              isLoading={clearSyncHistoryMutation.isPending}
              loadingText="Clearing..."
              onClick={() => clearSyncHistoryMutation.mutate()}
            >
              Clear sync history
            </LoadingButton>
          </div>
        </div>
      </AppDialog>

      {/* MODAL: Factory Database Reset */}
      <AppDialog
        open={isResetDbOpen}
        onOpenChange={(open) => {
          if (!open && !actionLoading) setIsResetDbOpen(false);
        }}
        preventDismiss={actionLoading}
        title="Confirm Factory Reset"
        maxWidth="md"
      >
        <div className="space-y-3.5 text-xs">
          <div className="p-3 rounded-md bg-destructive-surface border border-destructive/30 text-destructive space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Extreme Impact Operation</span>
            </div>
            <p className="text-xs leading-relaxed">
              This will wipe all <strong>user requests</strong> and{" "}
              <strong>sync job records</strong>. User accounts and audit logs
              will be kept.
            </p>
            <p className="text-[11px] font-medium">
              To proceed, please type{" "}
              <span className="font-mono font-bold bg-destructive/20 px-1 py-0.5 rounded">
                RESET
              </span>{" "}
              below:
            </p>
          </div>

          <Input
            type="text"
            value={resetConfirmInput}
            onChange={(e) => setResetConfirmInput(e.target.value)}
            placeholder="Type RESET to confirm"
            aria-label="Type RESET to confirm"
            className="border-destructive/50 bg-card text-xs font-mono focus-visible:ring-destructive/40"
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={actionLoading}
              onClick={() => setIsResetDbOpen(false)}
            >
              Cancel
            </Button>
            <LoadingButton
              type="button"
              variant="destructive"
              size="sm"
              isLoading={resetDatabaseMutation.isPending}
              loadingText="Resetting..."
              disabled={resetConfirmInput.trim().toUpperCase() !== "RESET"}
              onClick={() => resetDatabaseMutation.mutate()}
            >
              Confirm & reset database
            </LoadingButton>
          </div>
        </div>
      </AppDialog>
    </div>
  );
}

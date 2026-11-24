"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { settingsService } from "@/lib/api";
import { logKeys, requestKeys, settingsKeys, syncKeys } from "@/lib/query-keys";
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { StatusAlert } from "@/components/status-alert";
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
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>Access restricted</EmptyTitle>
              <EmptyDescription>
                Database maintenance and system settings require administrator
                privileges.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">
            System Settings
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Database maintenance, storage telemetry, and log retention
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => statsQuery.refetch()}
          disabled={loading}
          className="self-start sm:self-auto"
        >
          <RotateCcw
            data-icon="inline-start"
            className={cn(loading && "animate-spin")}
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card size="sm">
          <CardHeader>
            <CardDescription>Access Requests</CardDescription>
            {loading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
                {stats?.requests_count.toLocaleString() ?? "—"}
              </CardTitle>
            )}
            <CardAction>
              <FileText className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Audit Logs</CardDescription>
            {loading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
                {stats?.logs_count.toLocaleString() ?? "—"}
              </CardTitle>
            )}
            <CardAction>
              <Database className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Sync History</CardDescription>
            {loading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
                {stats?.sync_history_count.toLocaleString() ?? "—"}
              </CardTitle>
            )}
            <CardAction>
              <RefreshCw className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>System Users</CardDescription>
            {loading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <CardTitle className="font-mono text-2xl font-semibold tabular-nums">
                {stats?.users_count.toLocaleString() ?? "—"}
              </CardTitle>
            )}
            <CardAction>
              <Users className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>

        <Card size="sm" className="sm:col-span-2 lg:col-span-1">
          <CardHeader>
            <CardDescription>DB Size</CardDescription>
            {loading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <CardTitle className="truncate font-mono text-2xl font-semibold tabular-nums">
                {stats ? formatBytes(stats.db_size_bytes) : "—"}
              </CardTitle>
            )}
            <CardAction>
              <HardDrive className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Database className="size-4 text-muted-foreground" />
            <span>Controlled Operations &amp; Danger Zone</span>
          </CardTitle>
          <CardDescription>
            Database cleanup and destructive maintenance operations
          </CardDescription>
          <CardAction>
            <Badge variant="outline" className="font-mono">
              Admin required
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent className="divide-y p-0">
          <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="max-w-prose space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold">Clear Access Requests</h3>
                <Badge variant="destructive">Destructive</Badge>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Permanently removes all imported and synchronized access request
                entries from the database. Recorded in audit log.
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
              <span>Clear ({stats?.requests_count.toLocaleString() ?? 0})</span>
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="max-w-prose space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold">Prune Audit Logs</h3>
                <Badge variant="secondary">Maintenance</Badge>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Prune old audit records by retention window (30 days, 90 days,
                or complete wipe) to optimize database storage.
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
              <span>Prune ({stats?.logs_count.toLocaleString() ?? 0})</span>
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="max-w-prose space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold">Clear Sync History</h3>
                <Badge variant="secondary">Maintenance</Badge>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Clears crawler execution history runs and logged status messages
                without removing ingested access requests.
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
                Clear history ({stats?.sync_history_count.toLocaleString() ?? 0})
              </span>
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-3 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="max-w-prose space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-destructive">
                  Factory Database Reset
                </h3>
                <Badge variant="destructive">High Impact</Badge>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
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
              className="shrink-0 self-start sm:self-auto"
            >
              <AlertTriangle data-icon="inline-start" />
              <span>Reset database</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={isClearRequestsOpen}
        onOpenChange={(open) => {
          if (!open && !actionLoading) setIsClearRequestsOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Clear Access Requests</DialogTitle>
            <DialogDescription>
              This action permanently deletes all employee access requests.
            </DialogDescription>
          </DialogHeader>
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle>
              Delete all {stats?.requests_count.toLocaleString() ?? 0} request
              records?
            </AlertTitle>
            <AlertDescription>
              This action cannot be reversed.
            </AlertDescription>
          </Alert>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={actionLoading}
              onClick={() => setIsClearRequestsOpen(false)}
            >
              Cancel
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
              Confirm delete all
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
            <DialogTitle>Prune Audit Logs</DialogTitle>
            <DialogDescription>
              Select the retention period for security and activity audit logs.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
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
                    <span className="block text-[11px] text-muted-foreground">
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
              Cancel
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
              Prune selected logs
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
            <DialogTitle>Clear Sync History</DialogTitle>
            <DialogDescription>
              Are you sure you want to clear all{" "}
              {stats?.sync_history_count.toLocaleString() ?? 0} sync execution
              logs? Active requests will remain untouched.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={actionLoading}
              onClick={() => setIsClearSyncOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={clearSyncHistoryMutation.isPending}
              onClick={() => clearSyncHistoryMutation.mutate()}
            >
              {clearSyncHistoryMutation.isPending && (
                <Spinner data-icon="inline-start" />
              )}
              Clear sync history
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
            <DialogTitle>Confirm Factory Reset</DialogTitle>
            <DialogDescription>
              Type RESET below to wipe all user requests and sync job records.
            </DialogDescription>
          </DialogHeader>
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle>Extreme Impact Operation</AlertTitle>
            <AlertDescription>
              This will wipe all user requests and sync job records. User
              accounts and audit logs will be kept.
            </AlertDescription>
          </Alert>
          <Input
            type="text"
            value={resetConfirmInput}
            onChange={(e) => setResetConfirmInput(e.target.value)}
            placeholder="Type RESET to confirm"
            aria-label="Type RESET to confirm"
            className="font-mono"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={actionLoading}
              onClick={() => setIsResetDbOpen(false)}
            >
              Cancel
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
              Confirm &amp; reset database
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { settingsService } from "@/lib/api/settings";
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
import { Input } from "@repo/ui/components/input";
import { Spinner } from "@repo/ui/components/spinner";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { LogRetentionCard } from "./log-retention-card";
import { StatusToast } from "@/components/ui/status-toast";
import {
  AlertTriangle,
  Calendar,
  Database,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";

export default function SettingsPage() {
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

  const clearRequestsMutation = useMutation({
    mutationFn: () => settingsService.clearRequests(),
    onSuccess: (res) => {
      setIsClearRequestsOpen(false);
      setActionError("");
      setActionSuccess(
        res.message || "All user requests cleared successfully.",
      );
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

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-base font-semibold tracking-tight sm:text-lg">
          Settings
        </h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {isAdmin
            ? "Account credentials and system maintenance"
            : "Manage your account credentials and security"}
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
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="size-4 text-muted-foreground" />
              <span>Profile</span>
            </CardTitle>
            <CardDescription>Your active account details</CardDescription>
          </CardHeader>
          <CardContent className="grid divide-y p-0 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">Username</span>
              <span className="font-mono font-medium text-foreground">
                {user?.username || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">Full name</span>
              <span className="block truncate font-medium text-foreground">
                {user?.full_name || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">Role</span>
              <Badge variant="secondary" className="font-mono uppercase">
                {user?.role || "—"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <ChangePasswordForm variant="section" />

        {isAdmin && (
          <LogRetentionCard
            stats={stats}
            onSuccess={(msg) => setActionSuccess(msg)}
            onError={(msg) => setActionError(msg)}
          />
        )}

        {isAdmin && (
          <Card>
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Database className="size-4 text-muted-foreground" />
                <span>Maintenance</span>
              </CardTitle>
              <CardDescription>
                Database cleanup and reset operations
              </CardDescription>
              <CardAction>
                <Badge variant="outline" className="font-mono">
                  Admin
                </Badge>
              </CardAction>
            </CardHeader>

            <CardContent className="divide-y p-0">
              <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold">
                    Clear Access Requests
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Permanently removes all imported and synchronized access
                    request entries from the database.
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
                    Clear ({stats?.requests_count.toLocaleString() ?? 0})
                  </span>
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold">Prune Audit Logs</h3>
                  <p className="text-xs text-muted-foreground">
                    Prune old audit records by retention window (30 days, 90
                    days, or complete wipe).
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
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold">Clear Sync History</h3>
                  <p className="text-xs text-muted-foreground">
                    Clears crawler execution history runs without removing
                    ingested access requests.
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
                    Clear ({stats?.sync_history_count.toLocaleString() ?? 0})
                  </span>
                </Button>
              </div>

              <div className="flex flex-col justify-between gap-3 bg-destructive/5 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-xs font-semibold text-destructive">
                    Factory Database Reset
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Resets requests and sync histories to zero. Administrator
                    accounts and audit logs are preserved.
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
                <DialogTitle>Clear Access Requests</DialogTitle>
                <DialogDescription>
                  This action permanently deletes all employee access requests.
                </DialogDescription>
              </DialogHeader>
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>
                  Delete all {stats?.requests_count.toLocaleString() ?? 0}{" "}
                  request records?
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
                  Select the retention period for security and activity audit
                  logs.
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
                  {stats?.sync_history_count.toLocaleString() ?? 0} sync
                  execution logs? Active requests will remain untouched.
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
                  Type RESET below to wipe all user requests and sync job
                  records.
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
        </>
      )}
    </div>
  );
}

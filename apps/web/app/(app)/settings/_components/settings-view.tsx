"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/auth-context";
import { settingsService, type DatabaseStats } from "@/lib/api";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import { Badge } from "@repo/ui/components/badge";
import { Skeleton } from "@repo/ui/components/skeleton";
import { toast } from "@repo/ui/components/sonner";
import {
  Database,
  Trash2,
  AlertTriangle,
  RotateCcw,
  HardDrive,
  FileText,
  RefreshCw,
  Users,
  ShieldAlert,
  Calendar,
} from "lucide-react";

export function SettingsView() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [stats, setStats] = useState<DatabaseStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Modals state
  const [isClearRequestsOpen, setIsClearRequestsOpen] = useState(false);
  const [isClearLogsOpen, setIsClearLogsOpen] = useState(false);
  const [logsRetention, setLogsRetention] = useState<number | null>(30);
  const [isClearSyncOpen, setIsClearSyncOpen] = useState(false);
  const [isResetDbOpen, setIsResetDbOpen] = useState(false);
  const [resetConfirmInput, setResetConfirmInput] = useState("");

  const loadStats = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setLoading(true);
      const data = await settingsService.getDbStats();
      setStats(data);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load database stats",
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleClearRequests = async () => {
    try {
      setActionLoading(true);
      const res = await settingsService.clearRequests();
      toast.success(res.message || "All user requests cleared successfully");
      setIsClearRequestsOpen(false);
      loadStats();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to clear requests",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleClearLogs = async () => {
    try {
      setActionLoading(true);
      const res = await settingsService.clearLogs(logsRetention ?? undefined);
      toast.success(res.message || "Audit logs cleared successfully");
      setIsClearLogsOpen(false);
      loadStats();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to clear audit logs",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleClearSyncHistory = async () => {
    try {
      setActionLoading(true);
      const res = await settingsService.clearSyncHistory();
      toast.success(res.message || "Sync history cleared successfully");
      setIsClearSyncOpen(false);
      loadStats();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to clear sync history",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetDatabase = async () => {
    if (resetConfirmInput.trim().toUpperCase() !== "RESET") return;
    try {
      setActionLoading(true);
      const res = await settingsService.resetDatabase();
      toast.success(res.message || "Database reset successfully");
      setIsResetDbOpen(false);
      setResetConfirmInput("");
      loadStats();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to reset database",
      );
    } finally {
      setActionLoading(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 text-center bg-card rounded-md border border-border shadow-xs">
        <ShieldAlert className="w-10 h-10 text-destructive mx-auto mb-2" />
        <h2 className="text-sm font-semibold text-foreground">
          Access restricted
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          System settings and database management are only available to
          administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-border">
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
          onClick={loadStats}
          disabled={loading}
          className="gap-1.5 self-start sm:self-auto"
        >
          <RotateCcw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
          />
          <span>Refresh stats</span>
        </Button>
      </div>

      {/* Database Diagnostic KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-card rounded-md p-3.5 border border-border shadow-xs">
          <div className="flex items-center gap-2.5">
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
          </div>
        </div>

        <div className="bg-card rounded-md p-3.5 border border-border shadow-xs">
          <div className="flex items-center gap-2.5">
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
          </div>
        </div>

        <div className="bg-card rounded-md p-3.5 border border-border shadow-xs">
          <div className="flex items-center gap-2.5">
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
          </div>
        </div>

        <div className="bg-card rounded-md p-3.5 border border-border shadow-xs">
          <div className="flex items-center gap-2.5">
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
          </div>
        </div>

        <div className="bg-card rounded-md p-3.5 border border-border shadow-xs col-span-2 lg:col-span-1">
          <div className="flex items-center gap-2.5">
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
          </div>
        </div>
      </div>

      {/* Danger Zone Operations */}
      <div className="bg-card rounded-md border border-border shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-background/60">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-destructive" />
            <h2 className="text-xs sm:text-sm font-semibold text-foreground">
              Controlled Operations & Danger Zone
            </h2>
          </div>
          <span className="text-[11px] text-muted-foreground font-mono">
            Admin authorization required
          </span>
        </div>

        <div className="divide-y divide-border/70">
          {/* Action 1: Clear All Requests */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-2 border-l-destructive hover:bg-muted/30 transition">
            <div className="space-y-0.5 max-w-prose">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-foreground">
                  Clear Access Requests
                </h3>
                <Badge variant="danger" className="text-[10px] font-mono">
                  Destructive
                </Badge>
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
                <Badge variant="warning" className="text-[10px] font-mono">
                  Maintenance
                </Badge>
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
                <Badge variant="violet" className="text-[10px] font-mono">
                  Maintenance
                </Badge>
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
                Clear history ({stats?.sync_history_count.toLocaleString() ?? 0}
                )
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
                <Badge variant="danger" className="text-[10px] font-mono">
                  High Impact
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Resets requests and sync histories to zero. Administrator
                accounts and security audit logs are preserved. Requires typed
                confirmation.
              </p>
            </div>
            <Button
              type="button"
              variant="danger"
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
      </div>

      {/* System Technical Specifications */}
      <div className="bg-card rounded-md border border-border shadow-xs p-4">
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
      </div>

      {/* MODAL: Clear Requests Confirmation */}
      <Modal
        isOpen={isClearRequestsOpen}
        onClose={() => !actionLoading && setIsClearRequestsOpen(false)}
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
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={actionLoading}
              onClick={handleClearRequests}
            >
              {actionLoading ? "Clearing..." : "Confirm delete all"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Clean Audit Logs */}
      <Modal
        isOpen={isClearLogsOpen}
        onClose={() => !actionLoading && setIsClearLogsOpen(false)}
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
            <Button
              type="button"
              variant={logsRetention === null ? "danger" : "primary"}
              size="sm"
              disabled={actionLoading}
              onClick={handleClearLogs}
            >
              {actionLoading ? "Processing..." : "Prune selected logs"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Clear Sync History */}
      <Modal
        isOpen={isClearSyncOpen}
        onClose={() => !actionLoading && setIsClearSyncOpen(false)}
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
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={actionLoading}
              onClick={handleClearSyncHistory}
            >
              {actionLoading ? "Clearing..." : "Clear sync history"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Factory Database Reset */}
      <Modal
        isOpen={isResetDbOpen}
        onClose={() => !actionLoading && setIsResetDbOpen(false)}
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

          <div>
            <input
              type="text"
              value={resetConfirmInput}
              onChange={(e) => setResetConfirmInput(e.target.value)}
              placeholder="Type RESET to confirm"
              className="w-full px-3 py-1.5 rounded-md border border-destructive/50 bg-card text-foreground text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40"
            />
          </div>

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
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={
                actionLoading ||
                resetConfirmInput.trim().toUpperCase() !== "RESET"
              }
              onClick={handleResetDatabase}
            >
              {actionLoading ? "Resetting..." : "Confirm & reset database"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

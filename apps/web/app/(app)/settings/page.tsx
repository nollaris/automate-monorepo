"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { settingsService, type DatabaseStats } from "@/lib/api";
import { Alert } from "@/components/ui/Alert";
import { Modal } from "@/components/ui/Modal";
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

export default function SettingPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [stats, setStats] = useState<DatabaseStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modals state
  const [isClearRequestsOpen, setIsClearRequestsOpen] = useState(false);
  const [isClearLogsOpen, setIsClearLogsOpen] = useState(false);
  const [logsRetention, setLogsRetention] = useState<number | null>(30); // 30, 90, or null (all)
  const [isClearSyncOpen, setIsClearSyncOpen] = useState(false);
  const [isResetDbOpen, setIsResetDbOpen] = useState(false);
  const [resetConfirmInput, setResetConfirmInput] = useState("");

  const loadStats = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setLoading(true);
      const data = await settingsService.getDbStats();
      setStats(data);
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to load database stats",
      });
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
      setNotification({
        type: "success",
        message: res.message || "All user requests cleared successfully",
      });
      setIsClearRequestsOpen(false);
      loadStats();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to clear requests",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleClearLogs = async () => {
    try {
      setActionLoading(true);
      const res = await settingsService.clearLogs(logsRetention ?? undefined);
      setNotification({
        type: "success",
        message: res.message || "Audit logs cleared successfully",
      });
      setIsClearLogsOpen(false);
      loadStats();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to clear audit logs",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleClearSyncHistory = async () => {
    try {
      setActionLoading(true);
      const res = await settingsService.clearSyncHistory();
      setNotification({
        type: "success",
        message: res.message || "Sync history cleared successfully",
      });
      setIsClearSyncOpen(false);
      loadStats();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to clear sync history",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetDatabase = async () => {
    if (resetConfirmInput.trim().toUpperCase() !== "RESET") {
      setNotification({
        type: "error",
        message: "Please type RESET in capital letters to confirm",
      });
      return;
    }
    try {
      setActionLoading(true);
      const res = await settingsService.resetDatabase();
      setNotification({
        type: "success",
        message: res.message || "Database reset successfully",
      });
      setIsResetDbOpen(false);
      setResetConfirmInput("");
      loadStats();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to reset database",
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Access Denied</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          System settings and database management are only available to administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            System Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
            Manage system database storage, audit log retention, and system maintenance.
          </p>
        </div>
        <button
          type="button"
          onClick={loadStats}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition shadow-2xs self-start sm:self-auto cursor-pointer"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Stats
        </button>
      </div>

      {/* Notifications */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Database Diagnostic KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Access Requests</p>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {stats?.requests_count.toLocaleString() ?? "—"}
              </h3>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Audit Logs</p>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {stats?.logs_count.toLocaleString() ?? "—"}
              </h3>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Sync History</p>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {stats?.sync_history_count.toLocaleString() ?? "—"}
              </h3>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">System Users</p>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {stats?.users_count.toLocaleString() ?? "—"}
              </h3>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-2xs col-span-2 lg:col-span-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">DB Size</p>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                {stats ? formatBytes(stats.db_size_bytes) : "—"}
              </h3>
            </div>
          </div>
        </div>
      </div>

      {/* Database Management Actions */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                Data & Storage Management
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-0.5">
                Perform controlled administrative operations on request data, audit logs, and synchronization records.
              </p>
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {/* Action 1: Clear All Requests */}
          <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Clear All Access Requests
                </h3>
                <span className="px-2 py-0.5 text-2xs font-semibold rounded-full bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                  Destructive
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                Permanently removes all imported and synchronized employee access requests from the SQLite database.
                This operation is recorded in the audit logs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsClearRequestsOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-800 transition shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> Clear Requests ({stats?.requests_count.toLocaleString() ?? 0})
            </button>
          </div>

          {/* Action 2: Clean Audit Logs */}
          <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Clean Audit Logs
                </h3>
                <span className="px-2 py-0.5 text-2xs font-semibold rounded-full bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                  Maintenance
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                Prune old audit log records to optimize storage, keeping only recent security and operational logs.
                You can select retention intervals (30 days, 90 days, or clear all).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsClearLogsOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-200 dark:border-amber-800 transition shrink-0 cursor-pointer"
            >
              <Calendar className="w-4 h-4" /> Clean Audit Logs ({stats?.logs_count.toLocaleString() ?? 0})
            </button>
          </div>

          {/* Action 3: Clean Sync History */}
          <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Clear Sync History
                </h3>
                <span className="px-2 py-0.5 text-2xs font-semibold rounded-full bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800">
                  Maintenance
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                Clears past portal crawler sync job runs and execution logs from history without touching active requests.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsClearSyncOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/40 border border-purple-200 dark:border-purple-800 transition shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Clear Sync History ({stats?.sync_history_count.toLocaleString() ?? 0})
            </button>
          </div>

          {/* Action 4: Full Database Reset */}
          <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-rose-50/25 dark:bg-rose-950/10">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                  Reset Database (Danger Zone)
                </h3>
                <span className="px-2 py-0.5 text-2xs font-bold rounded-full bg-rose-600 text-white">
                  HIGH IMPACT
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                Clears all access request records and synchronization job history back to zero.
                User accounts and system audit records are preserved. Requires manual confirmation text.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setResetConfirmInput("");
                setIsResetDbOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 shadow-sm shadow-rose-600/25 transition shrink-0 cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" /> Reset Database
            </button>
          </div>
        </div>
      </div>

      {/* System Technical Specifications */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-2xs p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
          System & Storage Information
        </h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <dt className="text-slate-400 dark:text-slate-500 font-medium">Database Engine</dt>
            <dd className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">SQLite 3 (WAL Mode)</dd>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <dt className="text-slate-400 dark:text-slate-500 font-medium">Database File Path</dt>
            <dd className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 truncate" title={stats?.db_path || "automate.db"}>
              {stats?.db_path || "automate.db"}
            </dd>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <dt className="text-slate-400 dark:text-slate-500 font-medium">API Version & Standards</dt>
            <dd className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">v2.0.0 (Postman REST Best Practices)</dd>
          </div>
        </dl>
      </div>

      {/* MODAL: Clear Requests Confirmation */}
      <Modal
        isOpen={isClearRequestsOpen}
        onClose={() => !actionLoading && setIsClearRequestsOpen(false)}
        title="Clear All Access Requests"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs leading-relaxed flex gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-500" />
            <div>
              <p className="font-semibold">Are you sure you want to delete all request records?</p>
              <p className="mt-1">
                This will delete all <strong>{stats?.requests_count.toLocaleString() ?? 0}</strong> employee access request entries from the database.
                This action cannot be undone.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setIsClearRequestsOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleClearRequests}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm shadow-rose-600/25"
            >
              {actionLoading ? "Clearing..." : "Confirm Delete All"}
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Clean Audit Logs */}
      <Modal
        isOpen={isClearLogsOpen}
        onClose={() => !actionLoading && setIsClearLogsOpen(false)}
        title="Clean Audit Logs"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select the retention period for security and activity audit logs:
          </p>

          <div className="space-y-2">
            <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer">
              <input
                type="radio"
                name="retention"
                checked={logsRetention === 30}
                onChange={() => setLogsRetention(30)}
                className="text-blue-600"
              />
              <div className="text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Delete logs older than 30 days</span>
                <span className="text-slate-400 block text-2xs mt-0.5">(Recommended: keeps recent month activity)</span>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer">
              <input
                type="radio"
                name="retention"
                checked={logsRetention === 90}
                onChange={() => setLogsRetention(90)}
                className="text-blue-600"
              />
              <div className="text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Delete logs older than 90 days</span>
                <span className="text-slate-400 block text-2xs mt-0.5">(Quarterly archive retention)</span>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/20 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 cursor-pointer">
              <input
                type="radio"
                name="retention"
                checked={logsRetention === null}
                onChange={() => setLogsRetention(null)}
                className="text-rose-600"
              />
              <div className="text-xs text-rose-700 dark:text-rose-400">
                <span className="font-bold">Delete ALL audit logs ({stats?.logs_count.toLocaleString() ?? 0} records)</span>
                <span className="text-rose-500 block text-2xs mt-0.5">Wipes complete audit event history</span>
              </div>
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setIsClearLogsOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleClearLogs}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm shadow-amber-600/25"
            >
              {actionLoading ? "Processing..." : "Clean Selected Logs"}
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Clear Sync History */}
      <Modal
        isOpen={isClearSyncOpen}
        onClose={() => !actionLoading && setIsClearSyncOpen(false)}
        title="Clear Sync History"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Are you sure you want to clear all {stats?.sync_history_count.toLocaleString() ?? 0} sync execution records?
            This will wipe past crawler status runs from the history table.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setIsClearSyncOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleClearSyncHistory}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-purple-600 hover:bg-purple-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm shadow-purple-600/25"
            >
              {actionLoading ? "Clearing..." : "Clear History"}
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Full Reset Confirmation */}
      <Modal
        isOpen={isResetDbOpen}
        onClose={() => !actionLoading && setIsResetDbOpen(false)}
        title="Confirm Database Reset"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs leading-relaxed space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>Extreme Caution Required</span>
            </div>
            <p>
              This will wipe all <strong>user requests</strong> and <strong>sync job records</strong>.
              To confirm this action, please type <span className="font-mono font-bold bg-rose-100 dark:bg-rose-900/50 px-1.5 py-0.5 rounded">RESET</span> in the box below:
            </p>
          </div>

          <div>
            <input
              type="text"
              value={resetConfirmInput}
              onChange={(e) => setResetConfirmInput(e.target.value)}
              placeholder="Type RESET to confirm"
              className="w-full px-3.5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setIsResetDbOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionLoading || resetConfirmInput.trim().toUpperCase() !== "RESET"}
              onClick={handleResetDatabase}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm shadow-rose-600/25"
            >
              {actionLoading ? "Resetting..." : "Confirm & Reset Database"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

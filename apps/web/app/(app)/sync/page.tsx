"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  syncService,
  type SyncJob,
  type SyncHistoryItem,
} from "@/lib/api";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import {
  RefreshCw,
  XCircle,
  Play,
  Terminal,
  AlertTriangle,
  History,
  Copy,
  Check,
  Building,
  KeyRound,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export default function SyncPage() {
  const { user } = useAuth();
  const canSync = user?.role === "admin" || user?.role === "operator";

  // Configuration state
  const [selectedScope, setSelectedScope] = useState("all");
  const [showCredentials, setShowCredentials] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Job & Monitoring state
  const [currentJob, setCurrentJob] = useState<SyncJob | null>(null);
  const [history, setHistory] = useState<SyncHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  // Terminal & Log Viewer state
  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [viewHistoryJob, setViewHistoryJob] = useState<SyncHistoryItem | null>(null);
  const terminalBottomRef = useRef<HTMLDivElement>(null);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      setLoadingHistory(true);
      const data = await syncService.getHistory(20);
      setHistory(data);
    } catch {
      // ignore non-critical
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Load current job & history on mount
  useEffect(() => {
    loadHistory();
    syncService
      .getCurrentJob()
      .then((job) => {
        if (job) setCurrentJob(job);
      })
      .catch(() => { });
  }, [loadHistory]);

  // Polling mechanism while a job is running
  useEffect(() => {
    if (!currentJob || currentJob.status !== "running") return;

    const interval = setInterval(async () => {
      try {
        const updated = await syncService.getJob(currentJob.id);
        setCurrentJob(updated);
        if (updated.status !== "running") {
          loadHistory();
          if (updated.status === "completed") {
            setNotification({
              type: "success",
              message: `Sync completed! Processed ${updated.result?.saved_count ?? 0} request records.`,
            });
          } else if (updated.status === "cancelled") {
            setNotification({
              type: "error",
              message: "Sync operation was cancelled by user.",
            });
          }
        }
      } catch (err) {
        console.error("Polling error", err);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [currentJob, loadHistory]);

  // Terminal auto-scroll
  useEffect(() => {
    if (autoScroll && terminalBottomRef.current) {
      terminalBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [currentJob?.logs, autoScroll]);

  const handleStartSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSync) return;
    try {
      setSubmitting(true);
      const job = await syncService.startJob({
        hospital: selectedScope,
        username: username.trim() || undefined,
        password: password || undefined,
      });
      setCurrentJob(job);
      setNotification({
        type: "success",
        message: `Sync job initiated (ID: ${job.id}). Running in background.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to start sync job",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSync = async () => {
    if (!currentJob) return;
    try {
      setCancelling(true);
      const updated = await syncService.cancelJob(currentJob.id);
      setCurrentJob(updated);
      setIsCancelConfirmOpen(false);
      setNotification({
        type: "error",
        message: "Sync cancellation signal sent successfully. Halting crawler.",
      });
      loadHistory();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to cancel sync job",
      });
    } finally {
      setCancelling(false);
    }
  };

  const handleCopyLogs = (logs: string[]) => {
    navigator.clipboard.writeText(logs.join("\n"));
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const isRunning = currentJob?.status === "running";

  return (
    <div className="space-y-6 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Portal Synchronization
            </h1>
            {isRunning && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 animate-pulse">
                <RefreshCw className="w-3 h-3 animate-spin" /> In Progress
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
            Automated crawler synchronizes employee IT access requests from Paolo, Phyathai, and Prasit Pattana portals.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadHistory}
            disabled={loadingHistory}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition shadow-2xs cursor-pointer"
          >
            <History className="w-3.5 h-3.5" /> Refresh History
          </button>
        </div>
      </div>

      {/* Notifications */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Grid: Trigger Control & Live Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Sync Trigger Configuration Card */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-2xs p-5 sm:p-6 flex flex-col justify-between">
          <form onSubmit={handleStartSync} className="space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Select Hospital Scope
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                Choose the target hospital network to crawl and import access requests.
              </p>
            </div>

            <div className="space-y-2">
              {[
                { key: "all", name: "All Hospital Networks", desc: "Paolo + Phyathai + Prasit" },
                { key: "paolo", name: "Paolo Hospital Group", desc: "Paolo affiliates only" },
                { key: "phyathai", name: "Phyathai Hospital Group", desc: "Phyathai branches" },
                { key: "prasit", name: "Prasit Pattana Network", desc: "Prasit affiliates" },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-center justify-between p-3.5 rounded-xl border transition cursor-pointer ${selectedScope === item.key
                    ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 shadow-2xs"
                    : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="hospital_scope"
                      value={item.key}
                      checked={selectedScope === item.key}
                      onChange={(e) => setSelectedScope(e.target.value)}
                      disabled={isRunning}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        {item.name}
                      </span>
                      <span className="text-2xs text-slate-400 dark:text-slate-500 block">
                        {item.desc}
                      </span>
                    </div>
                  </div>
                </label>
              ))}
            </div>

            {/* Optional SSO Credential Override Toggle */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowCredentials(!showCredentials)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {showCredentials ? "Hide custom credentials override" : "Custom SSO credentials override (Optional)"}
                {showCredentials ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showCredentials && (
                <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-3">
                  <div>
                    <label className="text-2xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                      Employee ID / Username
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={isRunning}
                      placeholder="Uses PAOLO_USERNAME from environment if blank"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="text-2xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                      SSO Password
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isRunning}
                      placeholder="Uses PAOLO_PASSWORD from environment if blank"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Start Button */}
            <button
              type="submit"
              disabled={isRunning || submitting}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white shadow-sm shadow-blue-500/25 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Starting Job...
                </>
              ) : isRunning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Sync Currently Running...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> Start Portal Synchronization
                </>
              )}
            </button>
          </form>

          {/* Polite crawling notice */}
          <div className="mt-5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-2xs text-slate-400 dark:text-slate-500 leading-relaxed flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Polite crawling active: includes automated backoff delays and batch cooldowns to respect Cloudflare anti-bot thresholds.
            </span>
          </div>
        </div>

        {/* Right Column: Live Monitor & Cancel Controls */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-2xs p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isRunning
                  ? "bg-blue-50 dark:bg-blue-900/30 text-blue-600"
                  : currentJob?.status === "completed"
                    ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600"
                    : currentJob?.status === "cancelled"
                      ? "bg-amber-50 dark:bg-amber-900/30 text-amber-600"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                  }`}>
                  <Terminal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Live Monitor & Execution State
                  </h3>
                  <p className="text-2xs text-slate-400">
                    {currentJob ? `Job ID: #${currentJob.id} (${currentJob.scope.toUpperCase()})` : "No active job running"}
                  </p>
                </div>
              </div>

              {/* Status Badge & Cancel Action */}
              <div className="flex items-center gap-2">
                {currentJob && (
                  <span className={`px-2.5 py-1 text-2xs font-semibold rounded-full uppercase tracking-wider ${isRunning
                    ? "bg-blue-50 dark:bg-blue-900/30 text-blue-600 border border-blue-200 dark:border-blue-800"
                    : currentJob.status === "completed"
                      ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 border border-emerald-200 dark:border-emerald-800"
                      : currentJob.status === "cancelled"
                        ? "bg-amber-50 dark:bg-amber-900/30 text-amber-600 border border-amber-200 dark:border-amber-800"
                        : "bg-rose-50 dark:bg-rose-900/30 text-rose-600 border border-rose-200 dark:border-rose-800"
                    }`}>
                    {currentJob.status}
                  </span>
                )}

                {/* CANCEL BUTTON */}
                {isRunning && (
                  <button
                    type="button"
                    onClick={() => setIsCancelConfirmOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> ยกเลิกการ Sync
                  </button>
                )}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-2xs font-medium text-slate-500 dark:text-slate-400">
                <span className="truncate max-w-md">{currentJob?.message || "Idle"}</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {currentJob?.progress ?? 0}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${isRunning
                    ? "bg-blue-600 animate-pulse"
                    : currentJob?.status === "completed"
                      ? "bg-emerald-500"
                      : currentJob?.status === "cancelled"
                        ? "bg-amber-500"
                        : "bg-slate-400"
                    }`}
                  style={{ width: `${currentJob?.progress ?? 0}%` }}
                />
              </div>
            </div>

            {/* Terminal Window */}
            <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden text-2xs font-mono">
              <div className="px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-slate-400">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                  <span className="ml-2 text-3xs text-slate-400">crawler.stdout</span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1 text-3xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoScroll}
                      onChange={(e) => setAutoScroll(e.target.checked)}
                      className="rounded-sm text-blue-500 text-3xs"
                    />
                    Auto-scroll
                  </label>
                  {currentJob?.logs && currentJob.logs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopyLogs(currentJob.logs)}
                      className="hover:text-slate-200 inline-flex items-center gap-1 text-3xs cursor-pointer"
                    >
                      {copiedLogs ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      Copy
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3.5 h-56 overflow-y-auto space-y-1 text-slate-300 leading-relaxed">
                {currentJob?.logs && currentJob.logs.length > 0 ? (
                  currentJob.logs.map((line, idx) => (
                    <div key={idx} className="hover:bg-slate-900/60 rounded px-1">
                      <span className="text-slate-500 select-none mr-2">›</span>
                      <span>{line}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-600 italic py-8 text-center">
                    No active log output. Start a synchronization run to view real-time crawler events.
                  </div>
                )}
                <div ref={terminalBottomRef} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Sync History Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Recent Synchronization History
            </h3>
          </div>
          <span className="text-2xs text-slate-400">
            {history.length} past executions recorded
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-2xs">
                <th className="py-3 px-4 w-28">Job ID</th>
                <th className="py-3 px-4 w-32">Scope</th>
                <th className="py-3 px-4 w-28">Status</th>
                <th className="py-3 px-4 w-28">Records</th>
                <th className="py-3 px-4 w-32">Triggered By</th>
                <th className="py-3 px-4">Started At</th>
                <th className="py-3 px-4">Message</th>
                <th className="py-3 px-4 text-right w-20">Logs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {loadingHistory && history.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-500" />
                    Loading sync history...
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 dark:text-slate-500 italic">
                    No past synchronization jobs recorded yet.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-slate-100 text-2xs">
                      #{h.id}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase font-mono text-3xs font-semibold">
                        {h.scope}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold ${h.status === "completed"
                        ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                        : h.status === "cancelled"
                          ? "bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                          : h.status === "running"
                            ? "bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 animate-pulse"
                            : "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400"
                        }`}>
                        {h.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 font-mono">
                      {h.records_count}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {h.triggered_by || "System"}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono text-2xs whitespace-nowrap">
                      {h.started_at}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 truncate max-w-xs" title={h.message}>
                      {h.message || "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setViewHistoryJob(h)}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Cancel Sync Confirmation */}
      <Modal
        isOpen={isCancelConfirmOpen}
        onClose={() => !cancelling && setIsCancelConfirmOpen(false)}
        title="Confirm Cancellation"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs leading-relaxed flex gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold text-sm">Are you sure you want to cancel the active sync?</p>
              <p className="mt-1">
                The crawler will stop fetching remaining items immediately and safely close browser connections.
                Any access requests imported so far have already been saved to the database.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={cancelling}
              onClick={() => setIsCancelConfirmOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Keep Running
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancelSync}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm shadow-rose-600/25"
            >
              {cancelling ? "Stopping..." : "Stop & Cancel Sync"}
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL: View History Logs */}
      <Modal
        isOpen={viewHistoryJob !== null}
        onClose={() => setViewHistoryJob(null)}
        title={`Execution Logs: Job #${viewHistoryJob?.id}`}
        maxWidth="lg"
      >
        {viewHistoryJob && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between text-2xs text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-2">
              <span>Scope: <strong className="uppercase">{viewHistoryJob.scope}</strong></span>
              <span>Status: <strong className="uppercase">{viewHistoryJob.status}</strong></span>
              <span>Started: {viewHistoryJob.started_at}</span>
            </div>

            <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 font-mono text-2xs overflow-x-auto max-h-80 border border-slate-800 leading-relaxed whitespace-pre-wrap break-all">
              {viewHistoryJob.logs || "(No log output recorded for this run)"}
            </pre>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setViewHistoryJob(null)}
                className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

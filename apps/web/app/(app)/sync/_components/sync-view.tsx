"use client";

import React, { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { syncService, type SyncJob } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { Alert } from "@repo/ui/components/alert";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import {
  RefreshCw,
  XCircle,
  Play,
  Terminal,
  AlertTriangle,
  Copy,
  Check,
  Building,
  KeyRound,
} from "lucide-react";

export function SyncView() {
  const { user } = useAuth();
  const canSync = user?.role === "admin" || user?.role === "operator";

  // Configuration state
  const [selectedScope, setSelectedScope] = useState("all");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Job & Monitoring state
  const [currentJob, setCurrentJob] = useState<SyncJob | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  // Terminal & Log Viewer state
  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const isFirstMount = useRef(true);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const queryClient = useQueryClient();
  const logOffsetRef = useRef<number>(0);

  // Load current job on mount
  useEffect(() => {
    syncService
      .getCurrentJob()
      .then((job) => {
        if (job) {
          logOffsetRef.current = job.log_total ?? job.logs.length;
          setCurrentJob(job);
        }
      })
      .catch(() => {});
  }, []);

  // Polling mechanism while a job is running (2.5s, pauses when tab hidden)
  const runningJobId =
    currentJob && currentJob.status === "running" ? currentJob.id : null;

  useEffect(() => {
    if (!runningJobId) return;

    let cancelled = false;
    let inFlight = false;

    const poll = async () => {
      if (cancelled || inFlight) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      inFlight = true;
      try {
        const updated = await syncService.getJob(runningJobId, {
          logOffset: logOffsetRef.current,
        });
        if (cancelled) return;
        logOffsetRef.current =
          updated.log_total ?? logOffsetRef.current + updated.logs.length;
        setCurrentJob((prev) => ({
          ...updated,
          logs:
            prev && prev.id === updated.id
              ? [...prev.logs, ...updated.logs]
              : updated.logs,
        }));

        if (updated.status !== "running") {
          if (updated.status === "completed") {
            queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
            queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
            setNotification({
              type: "success",
              message: `Sync completed: processed ${updated.result?.saved_count ?? 0} request records.`,
            });
          } else if (updated.status === "cancelled") {
            setNotification({
              type: "error",
              message: "Sync operation cancelled by operator.",
            });
          }
        }
      } catch (err) {
        console.error("Polling error", err);
      } finally {
        inFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        poll();
      }
    };

    const interval = setInterval(poll, 2500);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [runningJobId, queryClient]);

  // Terminal internal auto-scroll (keeps terminal container pinned to bottom on log stream without scrolling the window)
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (autoScroll && terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop =
        terminalContainerRef.current.scrollHeight;
    }
  }, [currentJob?.logs, autoScroll]);

  const handleStartSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSync) return;
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setNotification({
        type: "error",
        message: "Portal username and password are required.",
      });
      return;
    }
    try {
      setSubmitting(true);
      logOffsetRef.current = 0;
      const job = await syncService.startJob({
        hospital: selectedScope,
        username: trimmedUser,
        password,
      });
      logOffsetRef.current = job.log_total ?? job.logs.length;
      setCurrentJob(job);
      setNotification({
        type: "success",
        message: `Sync job #${job.id} initiated in background.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to start sync job.",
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
        message: "Cancellation request dispatched to crawler.",
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to cancel sync job.",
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
    <div className="space-y-4 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#e2e2dc] dark:border-[#283244]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
              Portal Synchronization
            </h1>
            {isRunning && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-[#2f5bea]/10 text-[#2f5bea] border border-[#2f5bea]/30 animate-pulse">
                <RefreshCw className="w-2.5 h-2.5 animate-spin" /> RUNNING
              </span>
            )}
          </div>
          <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
            Synchronize employee IT access requests from Paolo and Phyathai
            portals
          </p>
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

      {/* Trigger Control Card */}
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] shadow-xs p-4">
        <form onSubmit={handleStartSync} className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-xs sm:text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6] flex items-center gap-2">
                <Building className="w-4 h-4 text-[#2f5bea]" />
                Select Portal Scope & Credentials
              </h2>
              <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
                Choose target hospital network and enter portal credentials to
                start synchronization
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Scope Selection */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  key: "all",
                  name: "All Networks",
                  desc: "Paolo + Phyathai",
                },
                {
                  key: "paolo",
                  name: "Paolo Hospital Group",
                  desc: "Paolo affiliates only",
                },
                {
                  key: "phyathai",
                  name: "Phyathai Hospital Group",
                  desc: "Phyathai branches",
                },
              ].map((item) => {
                const isSelected = selectedScope === item.key;
                return (
                  <label
                    key={item.key}
                    className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs transition cursor-pointer ${
                      isSelected
                        ? "border-[#2f5bea] bg-[#2f5bea]/10 text-[#1d2330] dark:text-[#f3f4f6] font-semibold"
                        : "border-[#e2e2dc] dark:border-[#283244] hover:bg-[#f6f6f3] dark:hover:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="hospital_scope"
                        value={item.key}
                        checked={isSelected}
                        onChange={(e) => setSelectedScope(e.target.value)}
                        disabled={isRunning}
                        className="text-[#2f5bea] focus:ring-[#2f5bea]"
                      />
                      <div>
                        <span className="block">{item.name}</span>
                        <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] font-normal block">
                          {item.desc}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-[#667085] uppercase">
                      {item.key}
                    </span>
                  </label>
                );
              })}
            </div>

            {/* Required Portal Credentials */}
            <div className="lg:col-span-5 p-3 rounded-md bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6]">
                <KeyRound className="w-3.5 h-3.5 text-[#2f5bea]" />
                <span>Portal Credentials (Required)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-[#1d2330] dark:text-[#f3f4f6] block mb-1">
                    Portal Username / ID
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isRunning}
                    placeholder="Enter username or employee ID"
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[#1d2330] dark:text-[#f3f4f6] block mb-1">
                    Portal Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isRunning}
                    placeholder="Enter portal password"
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={
                isRunning || submitting || !username.trim() || !password
              }
              className="gap-2"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Starting job...</span>
                </>
              ) : isRunning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Sync currently running...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Start portal synchronization</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* Live Execution Monitor (Full Width directly above Sync History) */}
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] shadow-xs p-4 space-y-3.5">
        <div className="flex items-center justify-between pb-2.5 border-b border-[#e2e2dc] dark:border-[#283244]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-[#11151c] text-[#1f8f5f] flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                Live Execution Monitor
              </h3>
              <p className="text-[11px] text-[#667085] font-mono">
                {currentJob
                  ? `Job #${currentJob.id} · Scope: ${currentJob.scope.toUpperCase()}`
                  : "No active job running"}
              </p>
            </div>
          </div>

          {/* Status & Cancel Action */}
          <div className="flex items-center gap-2">
            {currentJob && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-medium ${
                  isRunning
                    ? "bg-[#2f5bea]/10 text-[#2f5bea] border border-[#2f5bea]/30"
                    : currentJob.status === "completed"
                      ? "bg-[#edf8f3] dark:bg-[#142a22] text-[#1f8f5f] border border-[#1f8f5f]/30"
                      : currentJob.status === "cancelled"
                        ? "bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00] border border-[#d98a00]/30"
                        : "bg-[#fef2f2] dark:bg-[#2e1313] text-[#dc2626] border border-[#dc2626]/30"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isRunning
                      ? "bg-[#2f5bea]"
                      : currentJob.status === "completed"
                        ? "bg-[#1f8f5f]"
                        : currentJob.status === "cancelled"
                          ? "bg-[#d98a00]"
                          : "bg-[#dc2626]"
                  }`}
                />
                <span>{currentJob.status.toUpperCase()}</span>
              </span>
            )}

            {isRunning && (
              <button
                type="button"
                onClick={() => setIsCancelConfirmOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-[#dc2626] hover:bg-[#b91c1c] text-white transition cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel sync</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#667085]">
            <span className="truncate max-w-md">
              {currentJob?.message || "Ready"}
            </span>
            <span className="font-mono font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
              {currentJob?.progress ?? 0}%
            </span>
          </div>
          {/* Slim progress bar with status color */}
          <div className="w-full h-1.5 bg-[#e2e2dc] dark:bg-[#283244] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                isRunning
                  ? "bg-[#2f5bea]"
                  : currentJob?.status === "completed"
                    ? "bg-[#1f8f5f]"
                    : currentJob?.status === "cancelled"
                      ? "bg-[#d98a00]"
                      : "bg-[#dc2626]"
              }`}
              style={{ width: `${currentJob?.progress ?? 0}%` }}
            />
          </div>
        </div>

        {/* Terminal Console */}
        <div className="rounded-md bg-[#11151c] border border-[#283244] overflow-hidden text-xs font-mono shadow-xs">
          <div className="px-3 py-1.5 bg-[#181e28] border-b border-[#283244] flex items-center justify-between text-[#94a3b8] text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#1f8f5f]" />
              <span>crawler.stdout</span>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1 text-[11px] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="rounded text-[#2f5bea]"
                />
                <span>Auto-scroll</span>
              </label>
              {currentJob?.logs && currentJob.logs.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleCopyLogs(currentJob.logs)}
                  className="hover:text-white inline-flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  {copiedLogs ? (
                    <Check className="w-3 h-3 text-[#1f8f5f]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedLogs ? "Copied" : "Copy"}</span>
                </button>
              )}
            </div>
          </div>

          <div
            ref={terminalContainerRef}
            className="p-3 h-64 overflow-y-auto space-y-0.5 text-[#d4d4ce] text-[11px] leading-relaxed"
          >
            {currentJob?.logs && currentJob.logs.length > 0 ? (
              currentJob.logs.map((line, idx) => (
                <div
                  key={idx}
                  className="hover:bg-[#181e28]/60 px-1 py-0.2 rounded"
                >
                  <span className="text-[#667085] select-none mr-2">›</span>
                  <span
                    className={
                      line.includes("ERROR")
                        ? "text-[#dc2626]"
                        : line.includes("completed") || line.includes("100%")
                          ? "text-[#1f8f5f]"
                          : ""
                    }
                  >
                    {line}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-[#667085] italic py-8 text-center">
                Awaiting crawler events. Run portal synchronization to stream
                logs.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cancel Sync Confirmation Modal */}
      <Modal
        isOpen={isCancelConfirmOpen}
        onClose={() => !cancelling && setIsCancelConfirmOpen(false)}
        title="Confirm Cancellation"
        maxWidth="md"
      >
        <div className="space-y-3.5 text-xs">
          <div className="p-3 rounded-md bg-[#fdf6ea] dark:bg-[#2b2210] border border-[#d98a00]/30 text-[#d98a00] flex gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#d98a00] mt-0.5" />
            <div>
              <p className="font-semibold text-xs text-[#1d2330] dark:text-[#f3f4f6]">
                Stop active synchronization run?
              </p>
              <p className="mt-1 leading-relaxed">
                The crawler will immediately halt fetching remaining records and
                safely disconnect. Records imported so far remain saved in the
                database.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#e2e2dc] dark:border-[#283244]">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={cancelling}
              onClick={() => setIsCancelConfirmOpen(false)}
            >
              Keep running
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={cancelling}
              onClick={handleCancelSync}
            >
              {cancelling ? "Stopping..." : "Stop & cancel sync"}
            </Button>
          </div>
        </div>
      </Modal>

    </div>
  );
}

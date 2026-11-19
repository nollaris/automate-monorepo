"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import { syncService, type SyncScope, type SyncJob } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Terminal,
  KeyRound,
} from "lucide-react";

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const DEFAULT_SCOPES: SyncScope[] = [
  { key: "phyathai", name: "Phyathai Hospital Group" },
  { key: "paolo", name: "Paolo Hospital Group" },
  { key: "all", name: "All Networks (Paolo + Phyathai)" },
];

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [scopes, setScopes] = useState<SyncScope[]>(DEFAULT_SCOPES);
  const [selectedScope, setSelectedScope] = useState<string>("paolo");
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [isDone, setIsDone] = useState<boolean>(false);

  // Required portal credentials (never loaded from .env)
  const [customUsername, setCustomUsername] = useState<string>("");
  const [customPassword, setCustomPassword] = useState<string>("");

  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll logs to bottom
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  const [jobId, setJobId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const notifiedRef = useRef<string | null>(null);
  const logOffsetRef = useRef<number>(0);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  // Mirror server-side job into UI
  const applyJob = useCallback(
    (job: SyncJob, isIncremental = false) => {
      setProgress(job.progress);
      setStatusMessage(job.message);
      setLogs((prev) => (isIncremental ? [...prev, ...job.logs] : job.logs));
      logOffsetRef.current =
        job.log_total ??
        (isIncremental
          ? logOffsetRef.current + job.logs.length
          : job.logs.length);
      if (job.status === "completed") {
        setIsSyncing(false);
        setIsDone(true);
        setErrorMsg("");
        if (notifiedRef.current !== job.id) {
          notifiedRef.current = job.id;
          queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
          queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
          onSuccessRef.current(
            job.message || "Portal synchronization completed.",
          );
        }
      } else if (job.status === "error") {
        setIsSyncing(false);
        setErrorMsg(
          job.error || job.message || "Synchronization error encountered.",
        );
      } else {
        setIsSyncing(true);
      }
    },
    [queryClient],
  );

  // On open: load scopes and re-attach to existing running job if any
  useEffect(() => {
    if (!isOpen) return;
    syncService
      .getScopes()
      .then((data) => {
        if (data && data.length > 0) setScopes(data);
      })
      .catch(() => {});
    setProgress(0);
    setStatusMessage("");
    setLogs([]);
    logOffsetRef.current = 0;
    setErrorMsg("");
    setIsDone(false);
    setIsSyncing(false);
    setJobId(null);
    syncService
      .getCurrentJob()
      .then((job) => {
        if (job && job.status === "running") {
          setJobId(job.id);
          applyJob(job, false);
        }
      })
      .catch(() => {});
  }, [isOpen, applyJob]);

  // Polling loop (2.5s, pauses when tab hidden, incremental logs via log_offset)
  useEffect(() => {
    if (!isOpen || !jobId || !isSyncing) return;
    let stopped = false;
    let inFlight = false;

    const tick = async () => {
      if (stopped || inFlight) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      inFlight = true;
      try {
        const job = await syncService.getJob(jobId, {
          logOffset: logOffsetRef.current,
        });
        if (!stopped) applyJob(job, true);
      } catch {
        // transient network error
      } finally {
        inFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        tick();
      }
    };

    tick();
    const timer = setInterval(tick, 2500);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isOpen, jobId, isSyncing, applyJob]);

  const handleStartSync = async () => {
    const trimmedUser = customUsername.trim();
    if (!trimmedUser || !customPassword) {
      setErrorMsg("Portal username and password are required.");
      return;
    }
    setErrorMsg("");
    setIsDone(false);
    setProgress(0);
    setStatusMessage("Initiating synchronization runner...");
    setLogs([]);
    logOffsetRef.current = 0;
    try {
      const job = await syncService.startJob({
        hospital: selectedScope,
        username: trimmedUser,
        password: customPassword,
      });
      setJobId(job.id);
      applyJob(job, false);
    } catch (err: any) {
      const msg = err.message || "Unable to start synchronization job.";
      setErrorMsg(msg);
      setLogs((prev) => [...prev, `[ERROR] ${msg}`]);
      const current = await syncService.getCurrentJob().catch(() => null);
      if (current && current.status === "running") {
        setJobId(current.id);
        applyJob(current, false);
      }
    }
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-[#2f5bea]/10 text-[#2f5bea] flex items-center justify-center text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
          </div>
          <span>Portal Synchronization</span>
        </div>
      }
      maxWidth="lg"
    >
      <div className="space-y-4">
        {/* Scope Selector */}
        <div>
          <label className="block text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6] mb-1.5">
            Target Hospital Network
          </label>
          <div className="space-y-1.5">
            {scopes.map((scope) => {
              const isSelected = selectedScope === scope.key;
              return (
                <button
                  key={scope.key}
                  type="button"
                  disabled={isSyncing}
                  onClick={() => setSelectedScope(scope.key)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-md border text-left text-xs transition cursor-pointer ${
                    isSelected
                      ? "border-[#2f5bea] bg-[#2f5bea]/10 text-[#1d2330] dark:text-[#f3f4f6] font-semibold"
                      : "border-[#e2e2dc] dark:border-[#283244] hover:bg-[#f6f6f3] dark:hover:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6]"
                  } ${isSyncing ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isSelected
                          ? "bg-[#2f5bea]"
                          : "bg-[#e2e2dc] dark:bg-[#283244]"
                      }`}
                    />
                    <span>{scope.name}</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#667085] dark:text-[#94a3b8] uppercase">
                    {scope.key}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Required Portal Credentials */}
        <div className="rounded-md border border-[#e2e2dc] dark:border-[#283244] p-2.5 bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6] mb-2">
            <KeyRound className="w-3.5 h-3.5 text-[#2f5bea]" />
            <span>Portal Credentials (Required)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-[#1d2330] dark:text-[#f3f4f6] mb-1">
                Portal Username
              </label>
              <input
                type="text"
                required
                disabled={isSyncing}
                value={customUsername}
                onChange={(e) => setCustomUsername(e.target.value)}
                placeholder="Enter portal username or employee ID"
                className="w-full text-xs px-2.5 py-1 rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#1d2330] dark:text-[#f3f4f6] mb-1">
                Portal Password
              </label>
              <input
                type="password"
                required
                disabled={isSyncing}
                value={customPassword}
                onChange={(e) => setCustomPassword(e.target.value)}
                placeholder="Enter portal password"
                className="w-full text-xs px-2.5 py-1 rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
              />
            </div>
          </div>
        </div>

        {/* Progress Bar & Status */}
        {(isSyncing || progress > 0 || isDone || errorMsg) && (
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-[#1d2330] dark:text-[#f3f4f6] flex items-center gap-1.5 truncate max-w-sm">
                {isSyncing && (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#2f5bea]" />
                )}
                {isDone && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1f8f5f]" />
                )}
                {errorMsg && (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#dc2626]" />
                )}
                <span>{statusMessage || "Progress"}</span>
              </span>
              <span className="font-mono font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                {progress}%
              </span>
            </div>

            {/* Slim progress bar with status dot */}
            <div className="w-full h-1.5 bg-[#e2e2dc] dark:bg-[#283244] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  errorMsg
                    ? "bg-[#dc2626]"
                    : isDone
                      ? "bg-[#1f8f5f]"
                      : "bg-[#2f5bea]"
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Error Message */}
            {errorMsg && (
              <div className="p-2.5 bg-[#fef2f2] dark:bg-[#2e1313] border border-[#dc2626]/30 rounded-md text-xs text-[#dc2626] dark:text-[#f87171]">
                {errorMsg}
              </div>
            )}

            {/* Terminal Live Log */}
            <div className="mt-2.5">
              <div className="flex items-center gap-1 text-[11px] font-mono text-[#667085] dark:text-[#94a3b8] mb-1">
                <Terminal className="w-3 h-3 text-[#1f8f5f]" />
                <span>Live Crawler Log</span>
              </div>
              <div
                ref={logContainerRef}
                className="h-28 overflow-y-auto p-2 bg-[#11151c] text-[#f3f4f6] font-mono text-[11px] rounded-md border border-[#283244] space-y-0.5 leading-relaxed"
              >
                {logs.length === 0 ? (
                  <span className="text-[#667085]">
                    Awaiting crawler events...
                  </span>
                ) : (
                  logs.map((log, index) => (
                    <div
                      key={index}
                      className={
                        log.includes("ERROR")
                          ? "text-[#dc2626]"
                          : log.includes("100%") || log.includes("completed")
                            ? "text-[#1f8f5f]"
                            : "text-[#d4d4ce]"
                      }
                    >
                      {log}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e2dc] dark:border-[#283244]">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleClose}
          >
            {isSyncing
              ? "Close (keeps running in background)"
              : isDone
                ? "Done"
                : "Cancel"}
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isSyncing}
            onClick={handleStartSync}
            className="gap-1.5"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
            />
            <span>{isSyncing ? "Syncing..." : "Start sync"}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};

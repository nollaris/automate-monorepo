"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { syncService, type SyncScope, type SyncJob } from "@/lib/api";
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Terminal,
  KeyRound,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const DEFAULT_SCOPES: SyncScope[] = [
  { key: "phyathai", name: "Phyathai Hospital Group" },
  { key: "paolo", name: "Paolo Hospital Group" },
  { key: "prasit", name: "Prasit Pattana Network" },
  { key: "all", name: "All Networks (Paolo + Phyathai + Prasit)" },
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

  // Optional custom credentials toggle
  const [showCredentials, setShowCredentials] = useState<boolean>(false);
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
  const notifiedRef = useRef<string | null>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  // Mirror server-side job into UI
  const applyJob = useCallback((job: SyncJob) => {
    setProgress(job.progress);
    setStatusMessage(job.message);
    setLogs(job.logs);
    if (job.status === "completed") {
      setIsSyncing(false);
      setIsDone(true);
      setErrorMsg("");
      if (notifiedRef.current !== job.id) {
        notifiedRef.current = job.id;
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
  }, []);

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
    setErrorMsg("");
    setIsDone(false);
    setIsSyncing(false);
    setJobId(null);
    syncService
      .getCurrentJob()
      .then((job) => {
        if (job && job.status === "running") {
          setJobId(job.id);
          applyJob(job);
        }
      })
      .catch(() => {});
  }, [isOpen, applyJob]);

  // Polling loop
  useEffect(() => {
    if (!isOpen || !jobId || !isSyncing) return;
    let stopped = false;
    const tick = async () => {
      try {
        const job = await syncService.getJob(jobId);
        if (!stopped) applyJob(job);
      } catch {
        // transient network error
      }
    };
    tick();
    const timer = setInterval(tick, 1500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [isOpen, jobId, isSyncing, applyJob]);

  const handleStartSync = async () => {
    setErrorMsg("");
    setIsDone(false);
    setProgress(0);
    setStatusMessage("Initiating synchronization runner...");
    setLogs([]);
    try {
      const job = await syncService.startJob({
        hospital: selectedScope,
        username: customUsername.trim() || undefined,
        password: customPassword.trim() || undefined,
      });
      setJobId(job.id);
      applyJob(job);
    } catch (err: any) {
      const msg = err.message || "Unable to start synchronization job.";
      setErrorMsg(msg);
      setLogs((prev) => [...prev, `[ERROR] ${msg}`]);
      const current = await syncService.getCurrentJob().catch(() => null);
      if (current && current.status === "running") {
        setJobId(current.id);
        applyJob(current);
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

        {/* Optional Credentials Override */}
        <div className="rounded-md border border-[#e2e2dc] dark:border-[#283244] p-2.5 bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => setShowCredentials((prev) => !prev)}
            className="flex items-center justify-between w-full text-xs text-[#667085] dark:text-[#94a3b8] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <KeyRound className="w-3.5 h-3.5 text-[#2f5bea]" />
              <span>Override portal credentials (optional)</span>
            </span>
            {showCredentials ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {showCredentials && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 pt-2 border-t border-[#e2e2dc] dark:border-[#283244]">
              <div>
                <label className="block text-[11px] font-medium text-[#1d2330] dark:text-[#f3f4f6] mb-1">
                  Portal Username
                </label>
                <input
                  type="text"
                  disabled={isSyncing}
                  value={customUsername}
                  onChange={(e) => setCustomUsername(e.target.value)}
                  placeholder="Uses .env if blank"
                  className="w-full text-xs px-2.5 py-1 rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#1d2330] dark:text-[#f3f4f6] mb-1">
                  Portal Password
                </label>
                <input
                  type="password"
                  disabled={isSyncing}
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full text-xs px-2.5 py-1 rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
                />
              </div>
            </div>
          )}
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

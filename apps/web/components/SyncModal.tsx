"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Modal } from "./ui/Modal";
import { Button } from "./ui/Button";
import { syncService, type SyncScope, type SyncJob } from "@/lib/api";
import {
  RefreshCw,
  Building2,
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
  { key: "phyathai", name: "พญาไท (Phyathai)" },
  { key: "paolo", name: "เปาโล (Paolo)" },
  { key: "prasit", name: "ประสิทธิพัฒนา (Prasit Patana)" },
  { key: "all", name: "ทั้งหมด (All Hospitals)" },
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

  // Mirror a server-side job into the UI state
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
        onSuccessRef.current(job.message || "ซิงค์ข้อมูลจากระบบสำเร็จเรียบร้อย");
      }
    } else if (job.status === "error") {
      setIsSyncing(false);
      setErrorMsg(job.error || job.message || "เกิดข้อผิดพลาด");
    } else {
      setIsSyncing(true);
    }
  }, []);

  // On open: load scopes, reset, and re-attach to a job still running in background
  useEffect(() => {
    if (!isOpen) return;
    syncService
      .getScopes()
      .then((data) => {
        if (data && data.length > 0) setScopes(data);
      })
      .catch(() => {
        // fallback to default scopes
      });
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

  // Poll the job: short, independent requests (no long-lived stream to buffer/time out)
  useEffect(() => {
    if (!isOpen || !jobId || !isSyncing) return;
    let stopped = false;
    const tick = async () => {
      try {
        const job = await syncService.getJob(jobId);
        if (!stopped) applyJob(job);
      } catch {
        // transient network error: keep polling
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
    setStatusMessage("กำลังเริ่มงาน Sync เบื้องหลัง...");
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
      const msg = err.message || "ไม่สามารถเริ่มงาน Sync ได้";
      setErrorMsg(msg);
      setLogs((prev) => [...prev, `[ERROR] ${msg}`]);
      // Another job already running (409)? attach to it instead.
      const current = await syncService.getCurrentJob().catch(() => null);
      if (current && current.status === "running") {
        setJobId(current.id);
        applyJob(current);
      }
    }
  };

  // Closing is safe: the job keeps running on the server
  const handleClose = () => {
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="ซิงค์ข้อมูลจาก Paolo Automate Portal"
    >
      <div className="space-y-5">
        {/* Scope Selector */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
            เลือกสังกัด / โรงพยาบาลที่ต้องการดึงข้อมูล
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {scopes.map((scope) => {
              const isSelected = selectedScope === scope.key;
              return (
                <button
                  key={scope.key}
                  type="button"
                  disabled={isSyncing}
                  onClick={() => setSelectedScope(scope.key)}
                  className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-all ${
                    isSelected
                      ? "border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-500 ring-2 ring-emerald-500/20"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900"
                  } ${isSyncing ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <div
                    className={`p-2 rounded-md ${
                      isSelected
                        ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        isSelected
                          ? "text-emerald-900 dark:text-emerald-300 font-semibold"
                          : "text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {scope.name}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Credentials Accordion */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => setShowCredentials((prev) => !prev)}
            className="flex items-center justify-between w-full text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
          >
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              กำหนด Username/Password เฉพาะกิจ (หากไม่ระบุจะใช้ค่าจาก Server .env)
            </span>
            {showCredentials ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showCredentials && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  รหัสพนักงาน หรือ อีเมล
                </label>
                <input
                  type="text"
                  disabled={isSyncing}
                  value={customUsername}
                  onChange={(e) => setCustomUsername(e.target.value)}
                  placeholder="เช่น EMP-12345"
                  className="w-full text-sm px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  รหัสผ่าน
                </label>
                <input
                  type="password"
                  disabled={isSyncing}
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full text-sm px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Progress Bar & Status (Visible during or after sync) */}
        {(isSyncing || progress > 0 || isDone || errorMsg) && (
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                {isSyncing && (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                )}
                {isDone && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
                {errorMsg && (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                )}
                {statusMessage || "ความคืบหน้า"}
              </span>
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {progress}%
              </span>
            </div>

            {/* Visual Bar */}
            <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 rounded-full ${
                  errorMsg
                    ? "bg-rose-500"
                    : isDone
                    ? "bg-emerald-500"
                    : "bg-emerald-600"
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Error Message if any */}
            {errorMsg && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-md text-xs text-rose-700 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            {/* Live Log Console */}
            <div className="mt-3">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                <Terminal className="w-3 h-3" />
                <span>บันทึกสถานะการประมวลผล (Live Log)</span>
              </div>
              <div
                ref={logContainerRef}
                className="h-28 overflow-y-auto p-2.5 bg-slate-950 text-slate-300 font-mono text-[11px] rounded-md border border-slate-800 space-y-1"
              >
                {logs.length === 0 ? (
                  <span className="text-slate-600">รอดำเนินการ...</span>
                ) : (
                  logs.map((log, index) => (
                    <div
                      key={index}
                      className={
                        log.includes("ERROR")
                          ? "text-rose-400"
                          : log.includes("สำเร็จ") || log.includes("100%")
                          ? "text-emerald-400"
                          : "text-slate-300"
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
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
          >
            {isSyncing
              ? "ปิด (ทำงานต่อเบื้องหลัง)"
              : isDone
                ? "ปิดหน้าต่าง"
                : "ยกเลิก"}
          </Button>

          <Button
            type="button"
            variant="primary"
            disabled={isSyncing}
            onClick={handleStartSync}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <RefreshCw
              className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`}
            />
            <span>{isSyncing ? "กำลังซิงค์ข้อมูล..." : "เริ่มดึงข้อมูล (Start Sync)"}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};


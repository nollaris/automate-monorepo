"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Progress } from "@repo/ui/components/progress";
import { notify as toast } from "@/lib/notify";
import { syncService, type SyncScope, type SyncJob } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { syncJobSchema, type SyncJobFormValues } from "@/lib/schemas/sync";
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
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [isDone, setIsDone] = useState<boolean>(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<SyncJobFormValues>({
    resolver: zodResolver(syncJobSchema),
    defaultValues: {
      scope: "paolo",
      username: "",
      password: "",
    },
  });

  const selectedScope = watch("scope");

  const logContainerRef = useRef<HTMLDivElement>(null);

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
          const msg = job.message || "Portal synchronization completed.";
          toast.success(msg, { id: `sync-job-${job.id}` });
          onSuccessRef.current(msg);
        }
      } else if (job.status === "error") {
        setIsSyncing(false);
        const msg =
          job.error || job.message || "Synchronization error encountered.";
        setErrorMsg(msg);
        toast.error(msg, { id: `sync-job-${job.id}` });
      } else {
        setIsSyncing(true);
      }
    },
    [queryClient],
  );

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

  const onStartSync = async (values: SyncJobFormValues) => {
    setErrorMsg("");
    setIsDone(false);
    setProgress(0);
    setStatusMessage("Initiating synchronization runner...");
    setLogs([]);
    logOffsetRef.current = 0;
    try {
      const job = await syncService.startJob({
        hospital: values.scope,
        username: values.username.trim(),
        password: values.password,
      });
      setJobId(job.id);
      toast.loading(`Sync job #${job.id} running...`, {
        id: `sync-job-${job.id}`,
      });
      applyJob(job, false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Unable to start synchronization job.";
      setErrorMsg(msg);
      toast.error(msg);
      setLogs((prev) => [...prev, `[ERROR] ${msg}`]);
      const current = await syncService.getCurrentJob().catch(() => null);
      if (current && current.status === "running") {
        setJobId(current.id);
        applyJob(current, false);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-primary/10 text-primary flex items-center justify-center text-xs">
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
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            Target hospital network
          </label>
          <div className="space-y-1.5">
            {scopes.map((scope) => {
              const isSelected = selectedScope === scope.key;
              return (
                <button
                  key={scope.key}
                  type="button"
                  disabled={isSyncing}
                  onClick={() =>
                    setValue("scope", scope.key, { shouldValidate: true })
                  }
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-md border text-left text-xs transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
                    isSelected
                      ? "border-primary bg-primary/10 text-foreground font-semibold"
                      : "border-border hover:bg-muted text-foreground"
                  } ${isSyncing ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isSelected ? "bg-primary" : "bg-border"
                      }`}
                    />
                    <span>{scope.name}</span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {scope.key}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Required Portal Credentials */}
        <div className="rounded-md border border-border p-2.5 bg-background/60">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground mb-2">
            <KeyRound className="w-3.5 h-3.5 text-primary" />
            <span>Portal credentials (required)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              label="Portal Username"
              type="text"
              disabled={isSyncing}
              placeholder="Enter username or ID"
              error={errors.username?.message}
              {...register("username")}
            />
            <Input
              label="Portal Password"
              type="password"
              disabled={isSyncing}
              placeholder="Enter portal password"
              error={errors.password?.message}
              {...register("password")}
            />
          </div>
        </div>

        {/* Progress Bar & Status */}
        {(isSyncing || progress > 0 || isDone || errorMsg) && (
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-foreground flex items-center gap-1.5 truncate max-w-sm">
                {isSyncing && (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-primary" />
                )}
                {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-done" />}
                {errorMsg && (
                  <AlertTriangle className="w-3.5 h-3.5 text-destructive" />
                )}
                <span>{statusMessage || "Progress"}</span>
              </span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {progress}%
              </span>
            </div>

            <Progress
              value={progress}
              indicatorClassName={
                errorMsg ? "bg-destructive" : isDone ? "bg-done" : "bg-primary"
              }
            />

            {errorMsg && (
              <div className="p-2.5 bg-destructive-surface border border-destructive/30 rounded-md text-xs text-destructive">
                {errorMsg}
              </div>
            )}

            <div className="mt-2.5">
              <div className="flex items-center gap-1 text-[11px] font-mono text-muted-foreground mb-1">
                <Terminal className="w-3 h-3 text-done" />
                <span>Live crawler log</span>
              </div>
              <div
                ref={logContainerRef}
                className="h-28 overflow-y-auto p-2 bg-terminal text-terminal-foreground font-mono text-[11px] rounded-md border border-terminal-border space-y-0.5 leading-relaxed"
              >
                {logs.length === 0 ? (
                  <span className="text-terminal-muted-foreground">
                    Awaiting crawler events...
                  </span>
                ) : (
                  logs.map((log, index) => (
                    <div
                      key={index}
                      className={
                        log.includes("ERROR")
                          ? "text-destructive"
                          : log.includes("100%") || log.includes("completed")
                            ? "text-done"
                            : "text-terminal-foreground"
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
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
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
            onClick={handleSubmit(onStartSync)}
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

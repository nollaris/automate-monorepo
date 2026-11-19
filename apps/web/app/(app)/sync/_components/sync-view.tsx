"use client";

import React, { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { syncService, type SyncJob } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { toast } from "@repo/ui/components/sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { Progress } from "@repo/ui/components/progress";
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

  const [selectedScope, setSelectedScope] = useState("all");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [currentJob, setCurrentJob] = useState<SyncJob | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const isFirstMount = useRef(true);

  const queryClient = useQueryClient();
  const logOffsetRef = useRef<number>(0);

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
          const toastId = `sync-job-${updated.id}`;
          if (updated.status === "completed") {
            queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
            queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
            toast.success(
              `Sync completed: processed ${updated.result?.saved_count ?? 0} request records.`,
              { id: toastId },
            );
          } else if (updated.status === "cancelled") {
            toast.warning("Sync operation cancelled by operator.", {
              id: toastId,
            });
          } else if (updated.status === "error") {
            toast.error(
              updated.error || updated.message || "Sync job failed.",
              { id: toastId },
            );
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
      toast.error("Portal username and password are required.");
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
      toast.loading(`Sync job #${job.id} running in background...`, {
        id: `sync-job-${job.id}`,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to start sync job.";
      toast.error(msg);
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
      toast.warning("Cancellation request dispatched to crawler.", {
        id: `sync-job-${currentJob.id}`,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to cancel sync job.";
      toast.error(msg);
    } finally {
      setCancelling(false);
    }
  };

  const handleCopyLogs = (logs: string[]) => {
    navigator.clipboard.writeText(logs.join("\n"));
    setCopiedLogs(true);
    toast.success("Crawler logs copied to clipboard.");
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const isRunning = currentJob?.status === "running";

  const progressIndicatorClass = isRunning
    ? "bg-primary"
    : currentJob?.status === "completed"
      ? "bg-done"
      : currentJob?.status === "cancelled"
        ? "bg-pending"
        : "bg-destructive";

  return (
    <div className="space-y-4 w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-border">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
              Portal Synchronization
            </h1>
            {isRunning && (
              <Badge variant="cobalt" className="font-mono text-[10px] gap-1">
                <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                Running
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Synchronize employee IT access requests from Paolo and Phyathai
            portals
          </p>
        </div>
      </div>

      {/* Trigger Control Card */}
      <Card>
        <CardContent className="p-4">
          <form onSubmit={handleStartSync} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xs sm:text-sm font-semibold text-foreground flex items-center gap-2">
                  <Building className="w-4 h-4 text-primary" />
                  Select portal scope & credentials
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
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
                          ? "border-primary bg-primary/10 text-foreground font-semibold"
                          : "border-border hover:bg-muted text-foreground"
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
                          className="accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                        />
                        <div>
                          <span className="block">{item.name}</span>
                          <span className="text-[11px] text-muted-foreground font-normal block">
                            {item.desc}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {item.key}
                      </span>
                    </label>
                  );
                })}
              </div>

              {/* Required Portal Credentials */}
              <div className="lg:col-span-5 p-3 rounded-md bg-background border border-border space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <KeyRound className="w-3.5 h-3.5 text-primary" />
                  <span>Portal credentials (required)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Input
                    label="Portal Username / ID"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isRunning}
                    placeholder="Enter username or ID"
                  />
                  <Input
                    label="Portal Password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isRunning}
                    placeholder="Enter portal password"
                  />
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
        </CardContent>
      </Card>

      {/* Live Execution Monitor */}
      <Card>
        <CardHeader className="pb-2.5 border-b border-border flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-terminal text-done flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <CardTitle className="text-xs sm:text-sm">
                Live Execution Monitor
              </CardTitle>
              <p className="text-[11px] text-muted-foreground font-mono">
                {currentJob
                  ? `Job #${currentJob.id} · Scope: ${currentJob.scope}`
                  : "No active job running"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentJob && (
              <Badge
                variant={
                  isRunning
                    ? "cobalt"
                    : currentJob.status === "completed"
                      ? "success"
                      : currentJob.status === "cancelled"
                        ? "warning"
                        : "danger"
                }
                className="font-mono text-[11px] gap-1.5"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isRunning
                      ? "bg-primary"
                      : currentJob.status === "completed"
                        ? "bg-done"
                        : currentJob.status === "cancelled"
                          ? "bg-pending"
                          : "bg-destructive"
                  }`}
                />
                <span>{currentJob.status}</span>
              </Badge>
            )}

            {isRunning && (
              <Button
                type="button"
                variant="destructive"
                size="xs"
                onClick={() => setIsCancelConfirmOpen(true)}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel sync</span>
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-3.5">
          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span className="truncate max-w-md">
                {currentJob?.message || "Ready"}
              </span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {currentJob?.progress ?? 0}%
              </span>
            </div>
            <Progress
              value={currentJob?.progress ?? 0}
              indicatorClassName={progressIndicatorClass}
            />
          </div>

          {/* Terminal Console */}
          <div className="rounded-md bg-terminal border border-terminal-border overflow-hidden text-xs font-mono shadow-xs">
            <div className="px-3 py-1.5 bg-terminal-surface border-b border-terminal-border flex items-center justify-between text-terminal-muted-foreground text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-done" />
                <span>crawler.stdout</span>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1 text-[11px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    className="rounded accent-primary"
                  />
                  <span>Auto-scroll</span>
                </label>
                {currentJob?.logs && currentJob.logs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleCopyLogs(currentJob.logs)}
                    className="hover:text-terminal-foreground inline-flex items-center gap-1 text-[11px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
                  >
                    {copiedLogs ? (
                      <Check className="w-3 h-3 text-done" />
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
              className="p-3 h-64 overflow-y-auto space-y-0.5 text-terminal-foreground text-[11px] leading-relaxed"
            >
              {currentJob?.logs && currentJob.logs.length > 0 ? (
                currentJob.logs.map((line, idx) => (
                  <div
                    key={idx}
                    className="hover:bg-terminal-surface/60 px-1 py-0.5 rounded"
                  >
                    <span className="text-terminal-muted-foreground select-none mr-2">
                      ›
                    </span>
                    <span
                      className={
                        line.includes("ERROR")
                          ? "text-destructive"
                          : line.includes("completed") || line.includes("100%")
                            ? "text-done"
                            : ""
                      }
                    >
                      {line}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-terminal-muted-foreground italic py-8 text-center">
                  Awaiting crawler events. Run portal synchronization to stream
                  logs.
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cancel Sync Confirmation AlertDialog */}
      <AlertDialog
        open={isCancelConfirmOpen}
        onOpenChange={(open) => !cancelling && setIsCancelConfirmOpen(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm cancellation</AlertDialogTitle>
            <AlertDialogDescription>
              The crawler will immediately halt fetching remaining records and
              safely disconnect. Records imported so far remain saved in the
              database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="p-3 rounded-md bg-pending-surface border border-pending/30 text-pending flex gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="text-foreground font-medium">
              Stop active synchronization run?
            </span>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>
              Keep running
            </AlertDialogCancel>
            <AlertDialogAction disabled={cancelling} onClick={handleCancelSync}>
              {cancelling ? "Stopping..." : "Stop & cancel sync"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

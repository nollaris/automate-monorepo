"use client";

import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/auth-context";
import { syncService, type SyncJob } from "@/lib/api";
import { requestKeys, syncKeys } from "@/lib/query-keys";
import { syncJobSchema, type SyncJobFormValues } from "@/lib/schemas/sync";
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
import { Button } from "@repo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Progress } from "@repo/ui/components/progress";
import { FormField } from "@/components/form-field";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import { StatusBadge, type StatusBadgeTone } from "@/components/status-badge";
import {
  AlertTriangle,
  Building,
  Check,
  Copy,
  KeyRound,
  Play,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";

export function SyncView() {
  const { user } = useAuth();
  const canSync = user?.role === "admin" || user?.role === "operator";
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<SyncJobFormValues>({
    resolver: zodResolver(syncJobSchema),
    defaultValues: {
      scope: "all",
      username: "",
      password: "",
    },
  });

  const selectedScope = watch("scope");

  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const isFirstMount = useRef(true);
  const invalidatedJobRef = useRef<string | null>(null);

  const currentJobQuery = useQuery({
    queryKey: syncKeys.current(),
    queryFn: ({ signal }) => syncService.getCurrentJob(signal),
    enabled: canSync,
  });

  const resolvedJobId = activeJobId ?? currentJobQuery.data?.id ?? null;

  const jobQuery = useQuery({
    queryKey: syncKeys.job(resolvedJobId ?? "none"),
    queryFn: ({ signal }) => syncService.getJob(resolvedJobId!, { signal }),
    enabled: canSync && Boolean(resolvedJobId),
    initialData: () => {
      if (
        resolvedJobId &&
        currentJobQuery.data &&
        currentJobQuery.data.id === resolvedJobId
      ) {
        return currentJobQuery.data;
      }
      return undefined;
    },
    refetchInterval: (query) =>
      query.state.data?.status === "running" ? 2500 : false,
    refetchIntervalInBackground: false,
  });

  const currentJob: SyncJob | null =
    jobQuery.data ?? currentJobQuery.data ?? null;

  useEffect(() => {
    if (
      currentJob?.status === "completed" &&
      currentJob.id &&
      invalidatedJobRef.current !== currentJob.id
    ) {
      invalidatedJobRef.current = currentJob.id;
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
    }
  }, [currentJob?.id, currentJob?.status, queryClient]);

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

  const startSyncMutation = useMutation({
    mutationFn: (values: SyncJobFormValues) =>
      syncService.startJob({
        hospital: values.scope,
        username: values.username.trim(),
        password: values.password,
      }),
    onSuccess: (job) => {
      setActionError("");
      setActiveJobId(job.id);
      queryClient.setQueryData(syncKeys.current(), job);
      queryClient.setQueryData(syncKeys.job(job.id), job);
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to start sync job.",
      );
    },
  });

  const cancelSyncMutation = useMutation({
    mutationFn: (id: string) => syncService.cancelJob(id),
    onSuccess: (updated) => {
      setActionError("");
      setIsCancelConfirmOpen(false);
      queryClient.setQueryData(syncKeys.current(), updated);
      queryClient.setQueryData(syncKeys.job(updated.id), updated);
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to cancel sync job.",
      );
    },
  });

  const onStartSync = (values: SyncJobFormValues) => {
    if (!canSync) return;
    setActionError("");
    startSyncMutation.mutate(values);
  };

  const handleCancelSync = () => {
    if (!currentJob) return;
    cancelSyncMutation.mutate(currentJob.id);
  };

  const handleCopyLogs = (logs: string[]) => {
    navigator.clipboard.writeText(logs.join("\n"));
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const isRunning = currentJob?.status === "running";
  const submitting = startSyncMutation.isPending;
  const cancelling = cancelSyncMutation.isPending;

  const statusTone: StatusBadgeTone = isRunning
    ? "ad"
    : currentJob?.status === "completed"
      ? "done"
      : currentJob?.status === "cancelled"
        ? "pending"
        : "destructive";

  const progressClassName = isRunning
    ? "[&_[data-slot=progress-indicator]]:bg-primary"
    : currentJob?.status === "completed"
      ? "[&_[data-slot=progress-indicator]]:bg-done"
      : currentJob?.status === "cancelled"
        ? "[&_[data-slot=progress-indicator]]:bg-pending"
        : "[&_[data-slot=progress-indicator]]:bg-destructive";

  return (
    <div className="space-y-4 w-full">
      {/* Page Header */}
      <div className="flex flex-col">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
              Portal Synchronization
            </h1>
            {isRunning && (
              <StatusBadge
                tone="ad"
                icon={<RefreshCw className="w-2.5 h-2.5 animate-spin" />}
                className="font-mono text-[10px]"
              >
                Running
              </StatusBadge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Synchronize employee IT access requests from Paolo and Phyathai
            portals
          </p>
        </div>
      </div>

      {actionError && (
        <StatusAlert
          tone="error"
          message={actionError}
          onClose={() => setActionError("")}
        />
      )}

      {/* Trigger Control Card */}
      <Card>
        <CardContent className="p-4">
          <form onSubmit={handleSubmit(onStartSync)} className="space-y-4" noValidate>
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
                          value={item.key}
                          disabled={isRunning}
                          className="accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                          {...register("scope")}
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
                  <FormField
                    label="Portal Username / ID"
                    type="text"
                    disabled={isRunning}
                    placeholder="Enter username or ID"
                    error={errors.username?.message}
                    {...register("username")}
                  />
                  <FormField
                    label="Portal Password"
                    type="password"
                    disabled={isRunning}
                    placeholder="Enter portal password"
                    error={errors.password?.message}
                    {...register("password")}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <LoadingButton
                type="submit"
                variant="default"
                isLoading={submitting}
                loadingText="Starting job..."
                disabled={isRunning}
                className="gap-2"
              >
                {isRunning ? (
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
              </LoadingButton>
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
              <StatusBadge
                tone={statusTone}
                dot
                className="font-mono text-[11px] gap-1.5"
              >
                {currentJob.status}
              </StatusBadge>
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
              className={progressClassName}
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
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => handleCopyLogs(currentJob.logs)}
                    className="text-terminal-muted-foreground hover:text-terminal-foreground hover:bg-transparent h-auto px-1 py-0 text-[11px]"
                  >
                    {copiedLogs ? (
                      <Check className="w-3 h-3 text-done" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedLogs ? "Copied" : "Copy"}</span>
                  </Button>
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

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/auth-context";
import { syncService, type SyncJob } from "@/lib/api";
import { requestKeys, syncKeys } from "@/lib/query-keys";
import { syncJobSchema, type SyncJobFormValues } from "@/lib/schemas/sync";
import { cn } from "@repo/ui/lib/utils";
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
import { Card, CardContent } from "@repo/ui/components/card";
import { Progress } from "@repo/ui/components/progress";
import { FormField } from "@/components/form-field";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import {
  SyncStageStepper,
  isAuthErrorMessage,
  resolveSyncStage,
  sanitizeSyncLogLine,
} from "./sync-stage-stepper";
import { SyncHistoryTable } from "./sync-history-table";
import {
  AlertTriangle,
  Building,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Play,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";

const NETWORK_SCOPES = [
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
] as const;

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
  const typedPassword = watch("password");

  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isMonitorExpanded, setIsMonitorExpanded] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedLogs, setCopiedLogs] = useState(false);

  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const isFirstMount = useRef(true);
  const lastTerminalStatusRef = useRef<string | null>(null);

  const currentJobQuery = useQuery({
    queryKey: syncKeys.current(),
    queryFn: ({ signal }) => syncService.getCurrentJob(signal),
    enabled: canSync,
  });

  const historyQuery = useQuery({
    queryKey: syncKeys.history(30),
    queryFn: () => syncService.getHistory(30),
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

  const isRunning = currentJob?.status === "running";

  // Auto-expand monitor when running or failed
  useEffect(() => {
    if (currentJob?.status === "running" || currentJob?.status === "error") {
      setIsMonitorExpanded(true);
    }
  }, [currentJob?.id, currentJob?.status]);

  // Refresh requests & history when job finishes
  useEffect(() => {
    const status = currentJob?.status;
    const jobKey = currentJob?.id ? `${currentJob.id}:${status}` : null;
    if (
      jobKey &&
      (status === "completed" || status === "error" || status === "cancelled") &&
      lastTerminalStatusRef.current !== jobKey
    ) {
      lastTerminalStatusRef.current = jobKey;
      queryClient.invalidateQueries({ queryKey: syncKeys.history() });
      if (status === "completed") {
        queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
        queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
      }
    }
  }, [currentJob?.id, currentJob?.status, queryClient]);

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (autoScroll && isMonitorExpanded && terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop =
        terminalContainerRef.current.scrollHeight;
    }
  }, [currentJob?.logs, autoScroll, isMonitorExpanded]);

  const startSyncMutation = useMutation({
    mutationFn: (values: SyncJobFormValues) =>
      syncService.startJob({
        hospital: values.scope,
        username: values.username.trim(),
        password: values.password,
      }),
    onSuccess: (job) => {
      setActionError("");
      setIsMonitorExpanded(true);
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
      queryClient.invalidateQueries({ queryKey: syncKeys.history() });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to cancel sync job.",
      );
    },
  });

  const isStarting = startSyncMutation.isPending;
  const cancelling = cancelSyncMutation.isPending;

  const activeStage = useMemo(
    () => resolveSyncStage(currentJob, isStarting),
    [currentJob, isStarting],
  );

  const sanitizedLogs = useMemo(
    () =>
      (currentJob?.logs ?? []).map((line) =>
        sanitizeSyncLogLine(line, typedPassword),
      ),
    [currentJob?.logs, typedPassword],
  );

  const rawError =
    actionError || (currentJob?.status === "error" ? currentJob.error : "");
  const hasAuthError = isAuthErrorMessage(rawError);
  const nonAuthError = !hasAuthError ? rawError : "";

  const activeScopeMeta =
    NETWORK_SCOPES.find((s) => s.key === selectedScope) ?? NETWORK_SCOPES[0];

  const onStartSync = (values: SyncJobFormValues) => {
    if (!canSync) return;
    setActionError("");
    startSyncMutation.mutate(values);
  };

  const handleCancelSync = () => {
    if (!currentJob) return;
    cancelSyncMutation.mutate(currentJob.id);
  };

  const handleCopyLogs = () => {
    navigator.clipboard.writeText(sanitizedLogs.join("\n"));
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const progressClassName = isRunning
    ? "[&_[data-slot=progress-indicator]]:bg-primary"
    : currentJob?.status === "completed"
      ? "[&_[data-slot=progress-indicator]]:bg-done"
      : currentJob?.status === "cancelled"
        ? "[&_[data-slot=progress-indicator]]:bg-pending"
        : "[&_[data-slot=progress-indicator]]:bg-destructive";

  const statusDotClass = isRunning
    ? "bg-primary"
    : currentJob?.status === "completed"
      ? "bg-done"
      : currentJob?.status === "cancelled"
        ? "bg-pending"
        : currentJob?.status === "error"
          ? "bg-destructive"
          : "bg-muted-foreground/60";

  const startButtonLabel = isStarting
    ? "Connecting to portal..."
    : isRunning && activeStage
      ? `${activeStage.activeLabel}...`
      : currentJob?.status === "completed" && activeJobId
        ? "Synchronization completed · Run again"
        : "Start portal synchronization";

  return (
    <div className="space-y-4 w-full">
      {/* Page Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            Portal Synchronization
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-prose">
            Synchronize employee IT access requests from Paolo and Phyathai
            portals
          </p>
        </div>

        {currentJob && (
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-foreground shrink-0 pt-0.5">
            <span
              aria-hidden="true"
              className={cn("size-2 rounded-full", statusDotClass)}
            />
            <span>{currentJob.status}</span>
          </div>
        )}
      </div>

      {/* 5-Stage Synchronization Feedback */}
      {activeStage && (isRunning || isStarting || activeJobId) && (
        <SyncStageStepper stage={activeStage} />
      )}

      {nonAuthError && (
        <StatusAlert
          tone="error"
          message={nonAuthError}
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      {/* Compact Scope & Credentials Card */}
      <Card>
        <CardContent className="p-3.5 sm:p-4">
          <form
            onSubmit={handleSubmit(onStartSync)}
            className="space-y-3"
            noValidate
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              {/* Scope Selection */}
              <div className="lg:col-span-6 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Building className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>Target portal network</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {NETWORK_SCOPES.map((item) => {
                    const isSelected = selectedScope === item.key;
                    return (
                      <label
                        key={item.key}
                        className={cn(
                          "flex items-center justify-between px-3 py-2 rounded-md border text-xs transition-colors cursor-pointer",
                          isSelected
                            ? "border-primary bg-ad-blue-surface text-foreground font-medium"
                            : "border-border hover:bg-muted/60 text-foreground",
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="radio"
                            value={item.key}
                            disabled={isRunning || isStarting}
                            className="accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            {...register("scope")}
                          />
                          <div className="min-w-0">
                            <span className="block truncate">{item.name}</span>
                            <span className="text-[11px] text-muted-foreground font-normal block truncate">
                              {item.desc}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground shrink-0 ml-2">
                          {item.key}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Credential Handling */}
              <div className="lg:col-span-6 p-3 rounded-md bg-background border border-border space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground min-w-0">
                      <KeyRound className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="truncate">
                        Credentials for {activeScopeMeta.name}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground shrink-0">
                      <Lock className="w-3 h-3" />
                      <span>Not stored</span>
                    </span>
                  </div>

                  {hasAuthError && (
                    <StatusAlert
                      tone="error"
                      title="Portal authentication failed"
                      message={`${rawError}. Verify your ${activeScopeMeta.name} username and password, then retry.`}
                      onClose={
                        actionError ? () => setActionError("") : undefined
                      }
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <FormField
                      label="Portal username / ID"
                      type="text"
                      autoComplete="username"
                      disabled={isRunning || isStarting}
                      placeholder="Enter username or ID"
                      error={errors.username?.message}
                      {...register("username")}
                    />
                    <FormField
                      label="Portal password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      disabled={isRunning || isStarting}
                      placeholder="Enter portal password"
                      error={errors.password?.message}
                      endAdornment={
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
                          className="text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm p-0.5"
                        >
                          {showPassword ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      }
                      {...register("password")}
                    />
                  </div>
                </div>

                <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-muted-foreground max-w-prose">
                    Used only in memory for this sync run. Redacted from logs.
                  </p>
                  <LoadingButton
                    type="submit"
                    variant="default"
                    size="sm"
                    isLoading={isStarting}
                    loadingText="Connecting to portal..."
                    disabled={isRunning || isStarting || !canSync}
                    className="gap-1.5 shrink-0"
                  >
                    {isRunning ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>{startButtonLabel}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>{startButtonLabel}</span>
                      </>
                    )}
                  </LoadingButton>
                </div>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Collapsible Live Execution Monitor */}
      <Card>
        <div
          className={cn(
            "px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2",
            isMonitorExpanded && "border-b border-border",
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-6 h-6 rounded bg-terminal text-done flex items-center justify-center shrink-0">
              <Terminal className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold text-foreground">
                  Live execution monitor
                </h2>
                <span className="font-mono text-[11px] text-muted-foreground truncate">
                  {currentJob
                    ? `#${currentJob.id.slice(0, 8)} · ${currentJob.scope}`
                    : "Idle"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentJob && (
              <span className="font-mono text-[11px] font-medium text-foreground tabular-nums">
                {currentJob.progress ?? 0}%
              </span>
            )}

            {isRunning && (
              <Button
                type="button"
                variant="destructive"
                size="xs"
                onClick={() => setIsCancelConfirmOpen(true)}
              >
                <XCircle className="w-3 h-3" />
                <span>Cancel sync</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setIsMonitorExpanded((prev) => !prev)}
              aria-expanded={isMonitorExpanded}
              className="gap-1"
            >
              <span>{isMonitorExpanded ? "Collapse" : "Expand"}</span>
              {isMonitorExpanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </Button>
          </div>
        </div>

        {isMonitorExpanded && (
          <CardContent className="p-3.5 space-y-3">
            {/* Progress Bar */}
            <div className="space-y-1">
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

            {/* Sanitized Terminal Console */}
            <div className="rounded-md bg-terminal border border-terminal-border overflow-hidden text-xs font-mono">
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
                  {sanitizedLogs.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={handleCopyLogs}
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
                className="p-3 h-48 overflow-y-auto space-y-0.5 text-terminal-foreground text-[11px] leading-relaxed"
              >
                {sanitizedLogs.length > 0 ? (
                  sanitizedLogs.map((line, idx) => (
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
                  <div className="text-terminal-muted-foreground italic py-6 text-center">
                    Awaiting crawler events. Start synchronization to stream
                    logs.
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Synchronization History */}
      <SyncHistoryTable
        items={historyQuery.data ?? []}
        isLoading={historyQuery.isLoading}
        isFetching={historyQuery.isFetching}
        errorMessage={
          historyQuery.isError
            ? historyQuery.error instanceof Error
              ? historyQuery.error.message
              : "Failed to load synchronization history"
            : undefined
        }
        onRefresh={() => historyQuery.refetch()}
        secretToMask={typedPassword}
      />

      {/* Cancel Sync Confirmation AlertDialog */}
      <AlertDialog
        open={isCancelConfirmOpen}
        onOpenChange={(open) => !cancelling && setIsCancelConfirmOpen(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm cancellation</AlertDialogTitle>
            <AlertDialogDescription className="max-w-prose">
              The crawler will immediately halt fetching remaining records and
              safely disconnect. Records imported so far remain saved in the
              database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="p-3 rounded-md bg-pending-surface border border-pending/30 text-pending flex gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              In-flight portal pages may not be recorded until the next
              synchronization run.
            </span>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>
              Keep running
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelling}
              onClick={handleCancelSync}
            >
              {cancelling ? "Cancelling..." : "Cancel sync"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

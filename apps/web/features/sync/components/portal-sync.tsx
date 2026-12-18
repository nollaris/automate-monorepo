"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { settingsService } from "@/lib/api/settings";
import { syncService, type SyncJob } from "@/lib/api/sync";
import { requestKeys, syncKeys } from "@/lib/query-keys";
import { cn } from "@repo/ui/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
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
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Progress } from "@repo/ui/components/progress";
import { Switch } from "@repo/ui/components/switch";
import { StatusToast } from "@/components/ui/status-toast";
import { AutoSyncCard } from "./auto-sync-card";
import { sanitizeSyncLogLine } from "../utils/sanitize-log";
import {
  SyncStageStepper,
  isAuthErrorMessage,
  resolveSyncStage,
} from "./sync-stage-stepper";
import { SyncHistoryTable } from "./sync-history-table";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Terminal,
  XCircle,
} from "lucide-react";

export default function SyncPage() {
  const { user } = useAuth();
  const canSync = user?.role === "admin";
  const queryClient = useQueryClient();

  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [toastableJobId, setToastableJobId] = useState<string | null>(null);
  const [isMonitorExpanded, setIsMonitorExpanded] = useState(false);
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [autoSyncSuccess, setAutoSyncSuccess] = useState("");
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
      query.state.data?.status === "queued" ||
      query.state.data?.status === "running"
        ? 2500
        : false,
    refetchIntervalInBackground: false,
  });

  const currentJob: SyncJob | null =
    jobQuery.data ?? currentJobQuery.data ?? null;

  const isQueued = currentJob?.status === "queued";
  const isRunning =
    currentJob?.status === "running" || currentJob?.status === "queued";

  useEffect(() => {
    if (isRunning && currentJob?.id) {
      setToastableJobId(currentJob.id);
    }
    if (isRunning || currentJob?.status === "error") {
      setIsMonitorExpanded(true);
    }
  }, [currentJob?.id, currentJob?.status, isRunning]);

  useEffect(() => {
    const status = currentJob?.status;
    const jobKey = currentJob?.id ? `${currentJob.id}:${status}` : null;
    if (
      jobKey &&
      (status === "completed" ||
        status === "error" ||
        status === "cancelled") &&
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

  const triggerSyncMutation = useMutation({
    mutationFn: () => settingsService.triggerAutoSync(),
    onSuccess: (job) => {
      setActionError("");
      setIsMonitorExpanded(true);
      setActiveJobId(job.id);
      setToastableJobId(job.id);
      queryClient.setQueryData(syncKeys.current(), job);
      queryClient.setQueryData(syncKeys.job(job.id), job);
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to trigger sync job.",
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

  const isStarting = triggerSyncMutation.isPending;
  const cancelling = cancelSyncMutation.isPending;

  const activeStage = useMemo(
    () => resolveSyncStage(currentJob, isStarting),
    [currentJob, isStarting],
  );

  const sanitizedLogs = useMemo(
    () => (currentJob?.logs ?? []).map((line) => sanitizeSyncLogLine(line, "")),
    [currentJob?.logs],
  );

  const jobError =
    currentJob?.status === "error" && currentJob.id === toastableJobId
      ? currentJob.error
      : "";
  const rawError = actionError || jobError;
  const hasAuthError = isAuthErrorMessage(rawError);
  const nonAuthError = !hasAuthError ? rawError : "";

  const handleCancelSync = () => {
    if (!currentJob) return;
    cancelSyncMutation.mutate(currentJob.id);
  };

  const handleCopyLogs = () => {
    navigator.clipboard.writeText(sanitizedLogs.join("\n"));
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const statusBadgeVariant:
    "default" | "secondary" | "destructive" | "outline" = isRunning
    ? "default"
    : currentJob?.status === "completed"
      ? "secondary"
      : currentJob?.status === "error"
        ? "destructive"
        : "outline";

  return (
    <div className="w-full space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">
            Portal Synchronization
          </h1>
          <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
            Synchronize employee IT access requests from Paolo and Phyathai
            portals
          </p>
        </div>

        {currentJob && (
          <Badge variant={statusBadgeVariant} className="font-mono">
            {currentJob.status}
          </Badge>
        )}
      </div>

      {activeStage && (isRunning || isStarting || activeJobId) && (
        <SyncStageStepper stage={activeStage} />
      )}

      {nonAuthError && (
        <StatusToast
          tone="error"
          message={nonAuthError}
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      {autoSyncSuccess && (
        <StatusToast
          tone="success"
          message={autoSyncSuccess}
          onClose={() => setAutoSyncSuccess("")}
        />
      )}

      {hasAuthError && (
        <StatusToast
          tone="error"
          title="Portal authentication failed"
          message={`${rawError}. Verify your portal username and password, then retry.`}
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      <AutoSyncCard
        onSuccess={(msg) => setAutoSyncSuccess(msg)}
        onError={(msg) => setActionError(msg)}
        onTriggerSync={() => triggerSyncMutation.mutate()}
        isRunning={isRunning}
        isTriggering={isStarting}
      />

      <Card size="sm">
        <CardHeader className={cn(isMonitorExpanded && "border-b")}>
          <CardTitle className="flex items-center gap-2 text-xs font-semibold">
            <Terminal className="size-4 text-muted-foreground" />
            <span>Live execution monitor</span>
          </CardTitle>
          <CardDescription className="font-mono text-xs">
            {currentJob
              ? `#${currentJob.id.slice(0, 8)} · ${currentJob.scope}`
              : "Idle"}
          </CardDescription>
          <CardAction className="flex items-center gap-2">
            {isQueued && (
              <Badge variant="outline" className="font-mono text-xs">
                {currentJob?.queue_position
                  ? `Queued #${currentJob.queue_position}`
                  : "Queued"}
              </Badge>
            )}
            {currentJob && (
              <Badge variant="secondary" className="font-mono tabular-nums">
                {currentJob.progress ?? 0}%
              </Badge>
            )}

            {isRunning && (
              <Button
                type="button"
                variant="destructive"
                size="xs"
                onClick={() => setIsCancelConfirmOpen(true)}
              >
                <XCircle data-icon="inline-start" />
                <span>Cancel sync</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setIsMonitorExpanded((prev) => !prev)}
              aria-expanded={isMonitorExpanded}
            >
              <span>{isMonitorExpanded ? "Collapse" : "Expand"}</span>
              {isMonitorExpanded ? (
                <ChevronUp data-icon="inline-end" />
              ) : (
                <ChevronDown data-icon="inline-end" />
              )}
            </Button>
          </CardAction>
        </CardHeader>

        {isMonitorExpanded && (
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="max-w-md truncate">
                  {currentJob?.message || "Ready"}
                </span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {currentJob?.progress ?? 0}%
                </span>
              </div>
              <Progress value={currentJob?.progress ?? 0} />
            </div>

            <div className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 font-mono text-xs">
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-400">
                <span>crawler.stdout</span>
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs select-none">
                    <Switch
                      size="sm"
                      checked={autoScroll}
                      onCheckedChange={setAutoScroll}
                    />
                    <span>Auto-scroll</span>
                  </label>
                  {sanitizedLogs.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={handleCopyLogs}
                      className="text-zinc-400 hover:text-zinc-100"
                    >
                      {copiedLogs ? (
                        <Check data-icon="inline-start" />
                      ) : (
                        <Copy data-icon="inline-start" />
                      )}
                      <span>{copiedLogs ? "Copied" : "Copy"}</span>
                    </Button>
                  )}
                </div>
              </div>

              <div
                ref={terminalContainerRef}
                className="h-48 space-y-0.5 overflow-y-auto p-3 text-xs leading-relaxed text-zinc-100"
              >
                {sanitizedLogs.length > 0 ? (
                  sanitizedLogs.map((line, idx) => (
                    <div
                      key={idx}
                      className="rounded px-1 py-0.5 hover:bg-zinc-900/60"
                    >
                      <span className="mr-2 select-none text-zinc-500">›</span>
                      <span
                        className={
                          line.includes("ERROR") ? "text-destructive" : ""
                        }
                      >
                        {line}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-center italic text-zinc-400">
                    Awaiting crawler events. Start synchronization to stream
                    logs.
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        )}
      </Card>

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
      />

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
          <Alert>
            <AlertTriangle />
            <AlertTitle>In-flight pages</AlertTitle>
            <AlertDescription>
              In-flight portal pages may not be recorded until the next
              synchronization run.
            </AlertDescription>
          </Alert>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>
              Keep running
            </AlertDialogCancel>
            <AlertDialogAction disabled={cancelling} onClick={handleCancelSync}>
              {cancelling ? "Cancelling..." : "Cancel sync"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

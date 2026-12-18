"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { settingsService } from "@/lib/api/settings";
import { syncService, type SyncJob } from "@/lib/api/sync";
import { requestKeys, syncKeys } from "@/lib/query-keys";
import { Badge } from "@repo/ui/components/badge";
import { StatusToast } from "@/components/ui/status-toast";
import { AutoSyncCard } from "./auto-sync-card";
import {
  SyncStageStepper,
  isAuthErrorMessage,
  resolveSyncStage,
} from "./sync-stage-stepper";
import { SyncHistoryTable } from "./sync-history-table";

export default function SyncPage() {
  const { user } = useAuth();
  const canSync = user?.role === "admin";
  const queryClient = useQueryClient();

  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [toastableJobId, setToastableJobId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [autoSyncSuccess, setAutoSyncSuccess] = useState("");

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
    queryFn: ({ signal }) => syncService.getJob(resolvedJobId!, signal),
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

  const isRunning =
    currentJob?.status === "running" || currentJob?.status === "queued";

  useEffect(() => {
    if (isRunning && currentJob?.id) {
      setToastableJobId(currentJob.id);
    }
  }, [currentJob?.id, isRunning]);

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

  const triggerSyncMutation = useMutation({
    mutationFn: () => settingsService.triggerAutoSync(),
    onSuccess: (job) => {
      setActionError("");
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

  const isStarting = triggerSyncMutation.isPending;

  const activeStage = useMemo(
    () => resolveSyncStage(currentJob, isStarting),
    [currentJob, isStarting],
  );

  const jobError =
    currentJob?.status === "error" && currentJob.id === toastableJobId
      ? currentJob.error
      : "";
  const rawError = actionError || jobError;
  const hasAuthError = isAuthErrorMessage(rawError);
  const nonAuthError = !hasAuthError ? rawError : "";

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
    </div>
  );
}

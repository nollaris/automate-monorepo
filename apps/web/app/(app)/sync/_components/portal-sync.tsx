"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { settingsService, type AutoSyncSettings } from "@/lib/api/settings";
import {
  syncService,
  type SyncHistoryItem,
  type SyncJob,
} from "@/lib/api/sync";
import { requestKeys, settingsKeys, syncKeys } from "@/lib/query-keys";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { StatusToast } from "@/components/status-toast";
import Link from "next/link";
import {
  AlertTriangle,
  Play,
  RefreshCw,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { getSyncErrorHint } from "../_lib/sync-status";
import { SyncControlsProvider } from "./sync-controls-context";
import { SyncHistoryTable } from "./sync-history-table";
import { SyncSettingsDialog } from "./sync-settings-dialog";
import {
  SyncStageStepper,
  isAuthErrorMessage,
  resolveSyncStage,
} from "./sync-stage-stepper";
import { SyncSummaryCards } from "./sync-summary-cards";

interface PortalSyncProps {
  showHeader?: boolean;
  initialAutoSync?: AutoSyncSettings;
  initialCurrentJob?: SyncJob | null;
  initialHistory?: SyncHistoryItem[];
  historySlot?: React.ReactNode;
}

export default function SyncPage({
  showHeader = true,
  initialAutoSync,
  initialCurrentJob,
  initialHistory,
  historySlot,
}: PortalSyncProps = {}) {
  const { user } = useAuth();
  const canSync = user?.role === "admin";
  const queryClient = useQueryClient();

  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [toastableJobId, setToastableJobId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const lastTerminalStatusRef = useRef<string | null>(null);

  const autoSyncQuery = useQuery({
    queryKey: settingsKeys.autoSync(),
    queryFn: () => settingsService.getAutoSyncSettings(),
    initialData: initialAutoSync,
    enabled: canSync,
  });

  const currentJobQuery = useQuery({
    queryKey: syncKeys.current(),
    queryFn: ({ signal }) => syncService.getCurrentJob(signal),
    initialData: initialCurrentJob,
    enabled: canSync,
  });

  const historyQuery = useQuery({
    queryKey: syncKeys.history(30),
    queryFn: () => syncService.getHistory(30),
    initialData: initialHistory,
    enabled: canSync && !historySlot,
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
      queryClient.invalidateQueries({ queryKey: settingsKeys.autoSync() });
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
      setActionSuccess("");
      setActiveJobId(job.id);
      setToastableJobId(job.id);
      queryClient.setQueryData(syncKeys.current(), job);
      queryClient.setQueryData(syncKeys.job(job.id), job);
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "ไม่สามารถเริ่มงานซิงก์ข้อมูลได้",
      );
    },
  });

  const isStarting = triggerSyncMutation.isPending;

  const activeStage = useMemo(
    () => resolveSyncStage(currentJob, isStarting),
    [currentJob, isStarting],
  );

  const settings = autoSyncQuery.data;
  const hasCredentials =
    Boolean(settings?.portal_username?.trim()) &&
    Boolean(settings?.has_password);
  const showMissingAccountBanner =
    !autoSyncQuery.isLoading && !autoSyncQuery.isError && !hasCredentials;

  const latestRun = historyQuery.data?.[0] ?? null;

  const jobError =
    currentJob?.status === "error" && currentJob.id === toastableJobId
      ? currentJob.error
      : "";
  const rawError = actionError || jobError;
  const hasAuthError = isAuthErrorMessage(rawError);
  const errorHint = rawError ? getSyncErrorHint(rawError) : "";

  const settingsLoadError = autoSyncQuery.isError
    ? autoSyncQuery.error instanceof Error
      ? autoSyncQuery.error.message
      : "ไม่สามารถโหลดการตั้งค่าการซิงก์ได้"
    : "";

  const triggerDisabled =
    autoSyncQuery.isLoading || !hasCredentials || isRunning || isStarting;

  return (
    <SyncControlsProvider
      value={{
        hasCredentials: hasCredentials || autoSyncQuery.isLoading,
        openSettings: () => setIsSettingsOpen(true),
      }}
    >
    <div className="w-full min-w-0 space-y-4">
      <div
        className={
          showHeader
            ? "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            : "flex flex-wrap items-center justify-end gap-2"
        }
      >
        {showHeader && (
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-foreground">
              ซิงก์ข้อมูล
            </h1>
            <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
              ซิงก์รายการคำขอเปิดสิทธิ์ของพนักงานจากระบบพอร์ทัลโรงพยาบาล
            </p>
          </div>
        )}

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {showHeader && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/sync/patterns" />}
            >
              <SlidersHorizontal data-icon="inline-start" />
              <span>รูปแบบการซิงก์</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsSettingsOpen(true)}
            disabled={autoSyncQuery.isLoading}
          >
            <Settings data-icon="inline-start" />
            <span>ตั้งค่า</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => triggerSyncMutation.mutate()}
            disabled={triggerDisabled}
            title={
              !hasCredentials
                ? "กรุณาตั้งค่าชื่อผู้ใช้และรหัสผ่านพอร์ทัลก่อน"
                : isRunning
                  ? "กำลังซิงก์ข้อมูล กรุณารอสักครู่"
                  : "สั่งซิงก์ข้อมูลทันที"
            }
          >
            {isStarting ? (
              <Spinner data-icon="inline-start" />
            ) : isRunning ? (
              <RefreshCw data-icon="inline-start" className="animate-spin" />
            ) : (
              <Play data-icon="inline-start" />
            )}
            <span>
              {isStarting
                ? "กำลังเริ่ม..."
                : isRunning
                  ? "กำลังซิงก์..."
                  : "ซิงก์ทันที"}
            </span>
          </Button>
        </div>
      </div>

      {showMissingAccountBanner && (
        <Alert>
          <AlertTriangle />
          <AlertTitle>ยังไม่ได้ตั้งค่าบัญชีพอร์ทัล</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              กรุณาระบุชื่อผู้ใช้และรหัสผ่านพอร์ทัลก่อนสั่งซิงก์ข้อมูลหรือเปิดซิงก์อัตโนมัติ
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setIsSettingsOpen(true)}
              className="shrink-0 self-start sm:self-auto"
            >
              <Settings data-icon="inline-start" />
              <span>ตั้งค่าบัญชีพอร์ทัล</span>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {settingsLoadError && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>โหลดการตั้งค่าการซิงก์ไม่สำเร็จ</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {settingsLoadError} — กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => autoSyncQuery.refetch()}
              className="shrink-0 self-start sm:self-auto"
            >
              <RefreshCw data-icon="inline-start" />
              <span>ลองใหม่</span>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {activeStage && (isRunning || isStarting || Boolean(activeJobId)) && (
        <SyncStageStepper
          stage={activeStage}
          progress={isRunning ? currentJob?.progress : undefined}
          message={isRunning ? currentJob?.message : undefined}
        />
      )}

      {rawError && (
        <StatusToast
          tone="error"
          title={hasAuthError ? "ยืนยันตัวตนไม่สำเร็จ" : "ซิงก์ข้อมูลไม่สำเร็จ"}
          message={`${rawError} — ${errorHint}`}
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      {actionSuccess && (
        <StatusToast
          tone="success"
          message={actionSuccess}
          onClose={() => setActionSuccess("")}
        />
      )}

      <SyncSummaryCards
        settings={settings}
        settingsLoading={autoSyncQuery.isLoading}
        latestRun={latestRun}
        historyLoading={historyQuery.isLoading}
        isRunning={isRunning || isStarting}
      />

      {historySlot ?? (
        <SyncHistoryTable
          items={historyQuery.data ?? []}
          isLoading={historyQuery.isLoading}
          isFetching={historyQuery.isFetching}
          hasCredentials={hasCredentials || autoSyncQuery.isLoading}
          onOpenSettings={() => setIsSettingsOpen(true)}
          errorMessage={
            historyQuery.isError
              ? historyQuery.error instanceof Error
                ? historyQuery.error.message
                : "ไม่สามารถโหลดประวัติการซิงก์ข้อมูลได้"
              : undefined
          }
          onRefresh={() => historyQuery.refetch()}
        />
      )}

      <SyncSettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        settings={settings}
        isRunning={isRunning || isStarting}
        onSuccess={(msg) => setActionSuccess(msg)}
        onError={(msg) => setActionError(msg)}
      />
    </div>
    </SyncControlsProvider>
  );
}

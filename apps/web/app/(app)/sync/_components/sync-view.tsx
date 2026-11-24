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
import { Input } from "@repo/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import { Progress } from "@repo/ui/components/progress";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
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

  useEffect(() => {
    if (currentJob?.status === "running" || currentJob?.status === "error") {
      setIsMonitorExpanded(true);
    }
  }, [currentJob?.id, currentJob?.status]);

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

  const statusBadgeVariant: "default" | "secondary" | "destructive" | "outline" =
    isRunning
      ? "default"
      : currentJob?.status === "completed"
        ? "secondary"
        : currentJob?.status === "error"
          ? "destructive"
          : "outline";

  const startButtonLabel = isStarting
    ? "Connecting to portal..."
    : isRunning && activeStage
      ? `${activeStage.activeLabel}...`
      : currentJob?.status === "completed" && activeJobId
        ? "Synchronization completed · Run again"
        : "Start portal synchronization";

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
        <StatusAlert
          tone="error"
          message={nonAuthError}
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      <Card>
        <CardContent>
          <form
            onSubmit={handleSubmit(onStartSync)}
            className="space-y-4"
            noValidate
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-2.5 lg:col-span-6">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Building className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>Target portal network</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {NETWORK_SCOPES.map((item) => {
                    const isSelected = selectedScope === item.key;
                    return (
                      <label
                        key={item.key}
                        className={cn(
                          "flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-xs transition-colors",
                          isSelected
                            ? "border-primary bg-muted/60 font-medium"
                            : "border-border hover:bg-muted/40",
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="radio"
                            value={item.key}
                            disabled={isRunning || isStarting}
                            className="accent-primary"
                            {...register("scope")}
                          />
                          <div className="min-w-0">
                            <span className="block truncate">{item.name}</span>
                            <span className="block truncate text-[11px] font-normal text-muted-foreground">
                              {item.desc}
                            </span>
                          </div>
                        </div>
                        <Badge variant="outline" className="ml-2 shrink-0 font-mono">
                          {item.key}
                        </Badge>
                      </label>
                    );
                  })}
                </div>
              </div>

              <Card size="sm" className="lg:col-span-6">
                <CardHeader className="border-b">
                  <CardTitle className="flex items-center gap-1.5 text-xs font-semibold">
                    <KeyRound className="size-3.5 text-muted-foreground" />
                    <span className="truncate">
                      Credentials for {activeScopeMeta.name}
                    </span>
                  </CardTitle>
                  <CardAction>
                    <Badge variant="outline" className="text-[11px]">
                      <Lock data-icon="inline-start" />
                      Not stored
                    </Badge>
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between space-y-3">
                  <div className="space-y-3">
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

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="sync-username">Portal username / ID</Label>
                        <Input
                          id="sync-username"
                          type="text"
                          autoComplete="username"
                          disabled={isRunning || isStarting}
                          placeholder="Enter username or ID"
                          aria-invalid={Boolean(errors.username)}
                          {...register("username")}
                        />
                        {errors.username?.message && (
                          <p className="text-xs text-destructive">
                            {errors.username.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="sync-password">Portal password</Label>
                        <InputGroup>
                          <InputGroupInput
                            id="sync-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
                            disabled={isRunning || isStarting}
                            placeholder="Enter portal password"
                            aria-invalid={Boolean(errors.password)}
                            {...register("password")}
                          />
                          <InputGroupAddon align="inline-end">
                            <InputGroupButton
                              size="icon-xs"
                              onClick={() => setShowPassword((prev) => !prev)}
                              aria-label={
                                showPassword ? "Hide password" : "Show password"
                              }
                            >
                              {showPassword ? <EyeOff /> : <Eye />}
                            </InputGroupButton>
                          </InputGroupAddon>
                        </InputGroup>
                        {errors.password?.message && (
                          <p className="text-xs text-destructive">
                            {errors.password.message}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-2 pt-1 xs:flex-row xs:items-center">
                    <p className="max-w-prose text-[11px] text-muted-foreground">
                      Used only in memory for this sync run. Redacted from logs.
                    </p>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isRunning || isStarting || !canSync}
                      className="shrink-0"
                    >
                      {isStarting ? (
                        <Spinner data-icon="inline-start" />
                      ) : isRunning ? (
                        <RefreshCw
                          data-icon="inline-start"
                          className="animate-spin"
                        />
                      ) : (
                        <Play data-icon="inline-start" />
                      )}
                      <span>{startButtonLabel}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </form>
        </CardContent>
      </Card>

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

            <div className="overflow-hidden rounded-lg border border-terminal-border bg-terminal font-mono text-xs">
              <div className="flex items-center justify-between border-b border-terminal-border bg-terminal-surface px-3 py-1.5 text-[11px] text-terminal-muted-foreground">
                <span>crawler.stdout</span>
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] select-none">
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
                      className="text-terminal-muted-foreground hover:text-terminal-foreground"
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
                className="h-48 space-y-0.5 overflow-y-auto p-3 text-[11px] leading-relaxed text-terminal-foreground"
              >
                {sanitizedLogs.length > 0 ? (
                  sanitizedLogs.map((line, idx) => (
                    <div
                      key={idx}
                      className="rounded px-1 py-0.5 hover:bg-terminal-surface/60"
                    >
                      <span className="mr-2 select-none text-terminal-muted-foreground">
                        ›
                      </span>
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
                  <div className="py-6 text-center italic text-terminal-muted-foreground">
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
        secretToMask={typedPassword}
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

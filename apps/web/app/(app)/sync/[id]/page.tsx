"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/app/_lib/auth-context";
import { syncService } from "@/lib/api";
import { syncKeys } from "@/lib/query-keys";
import { StatusToast } from "@/components/status-toast";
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  formatSyncTimestamp,
  getStatusLabel,
  getStatusVariant,
  getSuccessFailureCounts,
} from "../_components/columns";
import { sanitizeSyncLogLine } from "../_components/sync-stage-stepper";
import { ArrowLeft, Check, Copy, ShieldAlert, Terminal } from "lucide-react";

function formatDuration(startedAt?: string | null, finishedAt?: string | null) {
  if (!startedAt || !finishedAt) return "-";
  const start = new Date(startedAt).getTime();
  const end = new Date(finishedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return "-";
  const totalSeconds = Math.round((end - start) / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

export default function SyncDetailPage() {
  const params = useParams();
  const id = (params?.id as string | undefined) ?? "";

  const { user } = useAuth();
  const canSync = user?.role === "admin";
  const [copied, setCopied] = useState(false);

  const {
    data: item,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: syncKeys.historyDetail(id),
    queryFn: ({ signal }) => syncService.getHistoryItem(id, signal),
    enabled: canSync && Boolean(id),
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const sanitizedLogs = useMemo(() => {
    if (!item?.logs) return [];
    return item.logs
      .split(/\r?\n/)
      .filter((line) => line.trim() !== "")
      .map((line) => sanitizeSyncLogLine(line));
  }, [item?.logs]);

  const handleCopyLogs = () => {
    navigator.clipboard.writeText(sanitizedLogs.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!canSync) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>Access restricted</EmptyTitle>
              <EmptyDescription>
                Portal synchronization details are strictly restricted to
                administrators.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  const counts = item ? getSuccessFailureCounts(item) : null;

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/sync" />}
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to Portal Sync</span>
        </Button>
      </div>

      {isLoading && (
        <div className="space-y-4" aria-busy="true">
          <Card>
            <CardHeader className="border-b">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="border-b">
              <Skeleton className="h-5 w-36" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-44 w-full" />
            </CardContent>
          </Card>
        </div>
      )}

      {isError && (
        <StatusToast
          tone="error"
          message={
            error instanceof Error
              ? error.message
              : "Failed to load synchronization run details"
          }
        />
      )}

      {!isLoading && !isError && item && (
        <>
          <Card>
            <CardHeader className="border-b">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-mono">
                  Execution #{item.id.slice(0, 8)}
                </CardTitle>
                <Badge variant="outline" className="font-mono">
                  {item.scope || "-"}
                </Badge>
                <Badge variant={getStatusVariant(item.status)}>
                  {getStatusLabel(item.status)}
                </Badge>
              </div>
              <CardDescription className="font-mono text-xs">
                {item.id}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 md:grid-cols-4">
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Started
                </span>
                <span className="font-mono tabular-nums">
                  {formatSyncTimestamp(item.started_at)}
                </span>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Completed
                </span>
                <span className="font-mono tabular-nums">
                  {formatSyncTimestamp(item.finished_at)}
                </span>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Duration
                </span>
                <span className="font-mono tabular-nums">
                  {formatDuration(item.started_at, item.finished_at)}
                </span>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Requests (Success / Failed)
                </span>
                <span className="font-mono tabular-nums">
                  <span className="font-medium text-foreground">
                    {counts?.success ?? 0}
                  </span>
                  <span className="mx-1 text-muted-foreground">/</span>
                  <span
                    className={
                      (counts?.failure ?? 0) > 0
                        ? "font-medium text-destructive"
                        : "text-muted-foreground"
                    }
                  >
                    {counts?.failure ?? 0}
                  </span>
                </span>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Source
                </span>
                <span className="font-mono">{item.source || "-"}</span>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Triggered by
                </span>
                <span className="font-mono">{item.triggered_by || "-"}</span>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <span className="block text-[10px] text-muted-foreground">
                  Summary message
                </span>
                <span className="text-foreground">
                  {item.message || "-"}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Terminal className="size-4 text-muted-foreground" />
                <span>Execution logs</span>
              </CardTitle>
              <CardAction>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleCopyLogs}
                  disabled={sanitizedLogs.length === 0}
                >
                  {copied ? (
                    <Check data-icon="inline-start" />
                  ) : (
                    <Copy data-icon="inline-start" />
                  )}
                  <span>{copied ? "Copied" : "Copy logs"}</span>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="max-h-96 space-y-0.5 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-100">
                {sanitizedLogs.length > 0 ? (
                  sanitizedLogs.map((line, i) => (
                    <div
                      key={i}
                      className="rounded px-1 py-0.5 whitespace-pre-wrap break-all hover:bg-zinc-900/60"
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
                  <div className="py-4 text-center italic text-zinc-400">
                    No log output recorded.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

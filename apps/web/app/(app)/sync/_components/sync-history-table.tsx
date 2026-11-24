"use client";

import React, { useMemo, useState } from "react";
import type { SyncHistoryItem } from "@/lib/api";
import { cn } from "@repo/ui/lib/utils";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  DataTable,
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { sanitizeSyncLogLine } from "./sync-stage-stepper";
import { FileText, History, RefreshCw } from "lucide-react";

interface SyncHistoryTableProps {
  items: SyncHistoryItem[];
  isLoading: boolean;
  isFetching: boolean;
  errorMessage?: string;
  onRefresh: () => void;
  secretToMask?: string;
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}:${ss}`;
}

function getStatusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status.toLowerCase()) {
    case "completed":
      return "secondary";
    case "running":
      return "default";
    case "error":
    case "failed":
      return "destructive";
    default:
      return "outline";
  }
}

function getStatusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "Completed";
    case "running":
      return "Running";
    case "cancelled":
      return "Cancelled";
    case "error":
    case "failed":
      return "Failed";
    default:
      return status || "Unknown";
  }
}

function getSuccessFailureCounts(item: SyncHistoryItem): {
  success: number;
  failure: number;
} {
  const status = item.status.toLowerCase();
  if (status === "error" || status === "failed") {
    return { success: 0, failure: Math.max(1, item.records_count || 0) };
  }
  return { success: item.records_count ?? 0, failure: 0 };
}

export function SyncHistoryTable({
  items,
  isLoading,
  isFetching,
  errorMessage,
  onRefresh,
  secretToMask,
}: SyncHistoryTableProps) {
  const [selectedLogsItem, setSelectedLogsItem] =
    useState<SyncHistoryItem | null>(null);

  const columns = useMemo<ColumnDef<SyncHistoryItem>[]>(
    () => [
      {
        accessorKey: "id",
        header: "Execution ID",
        meta: { headerClassName: "text-left", cellClassName: "text-left" },
        cell: ({ row }) => (
          <span
            className="font-mono text-xs font-semibold text-foreground"
            title={row.original.id}
          >
            #{row.original.id.slice(0, 8)}
          </span>
        ),
      },
      {
        accessorKey: "scope",
        header: "Portal / Network",
        meta: { headerClassName: "text-left", cellClassName: "text-left" },
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="font-mono">
              {row.original.scope || "-"}
            </Badge>
            {row.original.source && (
              <span className="text-xs text-muted-foreground">
                ({row.original.source})
              </span>
            )}
          </div>
        ),
      },
      {
        accessorKey: "started_at",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Started" />
        ),
        meta: { headerClassName: "text-left", cellClassName: "text-left" },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {formatTimestamp(row.original.started_at)}
          </span>
        ),
      },
      {
        accessorKey: "finished_at",
        header: "Completed",
        meta: { headerClassName: "text-left", cellClassName: "text-left" },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {formatTimestamp(row.original.finished_at)}
          </span>
        ),
      },
      {
        accessorKey: "records_count",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title="Requests"
            className="justify-end"
          />
        ),
        meta: { headerClassName: "text-right", cellClassName: "text-right" },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-foreground tabular-nums">
            {row.original.records_count ?? 0}
          </span>
        ),
      },
      {
        id: "counts",
        enableSorting: false,
        header: "Success / Failed",
        meta: { headerClassName: "text-right", cellClassName: "text-right" },
        cell: ({ row }) => {
          const { success, failure } = getSuccessFailureCounts(row.original);
          return (
            <span className="font-mono text-xs tabular-nums">
              <span className="font-medium text-foreground">{success}</span>
              <span className="mx-1 text-muted-foreground">/</span>
              <span
                className={
                  failure > 0
                    ? "font-medium text-destructive"
                    : "text-muted-foreground"
                }
              >
                {failure}
              </span>
            </span>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        meta: { headerClassName: "text-left", cellClassName: "text-left" },
        cell: ({ row }) => (
          <Badge
            variant={getStatusVariant(row.original.status)}
            title={row.original.message || undefined}
          >
            {getStatusLabel(row.original.status)}
          </Badge>
        ),
      },
      {
        id: "logs",
        enableSorting: false,
        header: "Logs",
        meta: { headerClassName: "w-16 text-right", cellClassName: "text-right" },
        cell: ({ row }) =>
          row.original.logs ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSelectedLogsItem(row.original)}
              aria-label={`View logs for execution ${row.original.id}`}
              title="View sanitized logs"
            >
              <FileText />
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">-</span>
          ),
      },
    ],
    [],
  );

  const sanitizedDialogLogs = useMemo(() => {
    if (!selectedLogsItem?.logs) return [];
    return selectedLogsItem.logs
      .split(/\r?\n/)
      .filter((line) => line.trim() !== "")
      .map((line) => sanitizeSyncLogLine(line, secretToMask));
  }, [selectedLogsItem?.logs, secretToMask]);

  return (
    <section aria-labelledby="sync-history-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <History className="size-4 shrink-0 text-muted-foreground" />
          <h2 id="sync-history-heading" className="text-sm font-semibold">
            Synchronization history
          </h2>
          {!isLoading && (
            <Badge variant="secondary" className="font-mono tabular-nums">
              {items.length}
            </Badge>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isFetching}
        >
          <RefreshCw
            data-icon="inline-start"
            className={cn(isFetching && "animate-spin")}
          />
          <span>Refresh</span>
        </Button>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 py-1"
              >
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-32 flex-1" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : errorMessage ? (
        <Card>
          <CardContent className="py-6 text-center text-xs text-destructive">
            {errorMessage}
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent>
            <Empty className="py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History />
                </EmptyMedia>
                <EmptyTitle>No synchronization runs yet</EmptyTitle>
                <EmptyDescription>
                  Completed, failed, and cancelled portal synchronization runs
                  will appear here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-2 md:hidden">
            {items.map((item) => {
              const { success, failure } = getSuccessFailureCounts(item);
              return (
                <Card key={item.id} size="sm">
                  <CardContent className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono font-semibold">
                          #{item.id.slice(0, 8)}
                        </span>
                        <Badge variant="outline" className="font-mono">
                          {item.scope}
                        </Badge>
                      </div>
                      <Badge variant={getStatusVariant(item.status)}>
                        {getStatusLabel(item.status)}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
                      <span>
                        {formatTimestamp(item.started_at)} →{" "}
                        {formatTimestamp(item.finished_at)}
                      </span>
                      <span>
                        {item.records_count ?? 0} req ({success}/{failure})
                      </span>
                    </div>

                    {item.logs && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setSelectedLogsItem(item)}
                        >
                          <FileText data-icon="inline-start" />
                          <span>View logs</span>
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={items}
              getRowId={(item) => item.id}
              features={{ enableSorting: true }}
            />
          </div>
        </>
      )}

      <Dialog
        open={!!selectedLogsItem}
        onOpenChange={(open) => {
          if (!open) setSelectedLogsItem(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm">
              Execution #{selectedLogsItem?.id.slice(0, 8)} logs
            </DialogTitle>
            {selectedLogsItem && (
              <DialogDescription>
                Scope: {selectedLogsItem.scope} · Started{" "}
                {formatTimestamp(selectedLogsItem.started_at)}
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto rounded-lg border border-terminal-border bg-terminal p-3 font-mono text-[11px] text-terminal-foreground space-y-0.5">
            {sanitizedDialogLogs.length > 0 ? (
              sanitizedDialogLogs.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  <span className="mr-2 select-none text-terminal-muted-foreground">
                    ›
                  </span>
                  <span>{line}</span>
                </div>
              ))
            ) : (
              <div className="py-4 text-center italic text-terminal-muted-foreground">
                No log lines recorded for this execution.
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

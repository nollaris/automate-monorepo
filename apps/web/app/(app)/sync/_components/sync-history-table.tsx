"use client";

import React, { useMemo, useState } from "react";
import type { SyncHistoryItem } from "@/lib/api";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { AppDialog } from "@/components/app-dialog";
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

function getStatusMeta(status: string): {
  label: string;
  dotClass: string;
  textClass: string;
  leftEdgeClass: string;
} {
  switch (status.toLowerCase()) {
    case "completed":
      return {
        label: "Completed",
        dotClass: "bg-done",
        textClass: "text-foreground font-medium",
        leftEdgeClass: "border-l-done",
      };
    case "running":
      return {
        label: "Running",
        dotClass: "bg-primary",
        textClass: "text-ad-blue font-medium",
        leftEdgeClass: "border-l-primary",
      };
    case "cancelled":
      return {
        label: "Cancelled",
        dotClass: "bg-pending",
        textClass: "text-pending font-medium",
        leftEdgeClass: "border-l-pending",
      };
    case "error":
    case "failed":
      return {
        label: "Failed",
        dotClass: "bg-destructive",
        textClass: "text-destructive font-medium",
        leftEdgeClass: "border-l-destructive",
      };
    default:
      return {
        label: status || "Unknown",
        dotClass: "bg-muted-foreground/60",
        textClass: "text-muted-foreground",
        leftEdgeClass: "border-l-border",
      };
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
            <span className="font-mono text-xs text-foreground">
              {row.original.scope || "-"}
            </span>
            {row.original.source && (
              <span className="text-[11px] text-muted-foreground">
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
              <span className="text-done font-medium">{success}</span>
              <span className="text-muted-foreground mx-1">/</span>
              <span
                className={
                  failure > 0
                    ? "text-destructive font-medium"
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
        cell: ({ row }) => {
          const meta = getStatusMeta(row.original.status);
          return (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-xs",
                meta.textClass,
              )}
              title={row.original.message || undefined}
            >
              <span
                aria-hidden="true"
                className={cn("size-1.5 rounded-full shrink-0", meta.dotClass)}
              />
              <span>{meta.label}</span>
            </span>
          );
        },
      },
      {
        id: "logs",
        enableSorting: false,
        header: "Logs",
        meta: { headerClassName: "text-right w-16", cellClassName: "text-right" },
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
              <FileText className="w-3.5 h-3.5" />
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
    <section aria-labelledby="sync-history-heading" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-muted-foreground shrink-0" />
          <h2
            id="sync-history-heading"
            className="text-sm font-semibold text-foreground"
          >
            Synchronization history
          </h2>
          {!isLoading && (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              ({items.length})
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={onRefresh}
          disabled={isFetching}
          className="gap-1.5"
        >
          <RefreshCw
            className={cn("w-3 h-3", isFetching && "animate-spin")}
          />
          <span>Refresh</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="bg-card rounded-md border border-border overflow-hidden divide-y divide-border/70">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="px-4 py-2.5 flex items-center justify-between gap-4"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-32 flex-1" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      ) : errorMessage ? (
        <div className="bg-card rounded-md border border-border px-4 py-6 text-center text-xs text-destructive">
          {errorMessage}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-card rounded-md border border-border overflow-hidden">
          <Empty className="border-0 rounded-none py-8">
            <EmptyMedia>
              <History className="w-5 h-5" />
            </EmptyMedia>
            <EmptyTitle>No synchronization runs yet</EmptyTitle>
            <EmptyDescription className="max-w-prose">
              Completed, failed, and cancelled portal synchronization runs will
              appear here.
            </EmptyDescription>
          </Empty>
        </div>
      ) : (
        <>
          {/* Mobile History List */}
          <div className="block md:hidden bg-card rounded-md border border-border overflow-hidden divide-y divide-border">
            {items.map((item) => {
              const meta = getStatusMeta(item.status);
              const { success, failure } = getSuccessFailureCounts(item);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "p-3 space-y-1.5 text-xs border-l-2",
                    meta.leftEdgeClass,
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-foreground">
                        #{item.id.slice(0, 8)}
                      </span>
                      <span className="font-mono text-muted-foreground truncate">
                        {item.scope}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 shrink-0",
                        meta.textClass,
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn("size-1.5 rounded-full", meta.dotClass)}
                      />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono tabular-nums">
                    <span>
                      {formatTimestamp(item.started_at)} →{" "}
                      {formatTimestamp(item.finished_at)}
                    </span>
                    <span>
                      {item.records_count ?? 0} req ({success}/{failure})
                    </span>
                  </div>

                  {item.logs && (
                    <div className="pt-1 flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setSelectedLogsItem(item)}
                      >
                        <FileText className="w-3 h-3" />
                        <span>View logs</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop History Table */}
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

      {/* Sanitized Historical Logs Modal */}
      <AppDialog
        open={!!selectedLogsItem}
        onOpenChange={(open) => {
          if (!open) setSelectedLogsItem(null);
        }}
        title={
          <span className="font-mono text-sm">
            Execution #{selectedLogsItem?.id.slice(0, 8)} logs
          </span>
        }
        description={
          selectedLogsItem
            ? `Scope: ${selectedLogsItem.scope} · Started ${formatTimestamp(selectedLogsItem.started_at)}`
            : undefined
        }
        maxWidth="2xl"
      >
        <div className="rounded-md bg-terminal border border-terminal-border p-3 max-h-80 overflow-y-auto font-mono text-[11px] text-terminal-foreground space-y-0.5">
          {sanitizedDialogLogs.length > 0 ? (
            sanitizedDialogLogs.map((line, i) => (
              <div key={i} className="leading-relaxed">
                <span className="text-terminal-muted-foreground select-none mr-2">
                  ›
                </span>
                <span>{line}</span>
              </div>
            ))
          ) : (
            <div className="text-terminal-muted-foreground italic py-4 text-center">
              No log lines recorded for this execution.
            </div>
          )}
        </div>
      </AppDialog>
    </section>
  );
}

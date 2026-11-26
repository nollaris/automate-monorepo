"use client";

import React, { useMemo, useState } from "react";
import type { SyncHistoryItem } from "@/lib/api";
import { cn } from "@repo/ui/lib/utils";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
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
import { sanitizeSyncLogLine } from "./sync-stage-stepper";
import {
  formatSyncTimestamp,
  getSyncHistoryColumns,
  SYNC_COLUMN_LABELS,
} from "./columns";
import { History, RefreshCw } from "lucide-react";

interface SyncHistoryTableProps {
  items: SyncHistoryItem[];
  isLoading: boolean;
  isFetching: boolean;
  errorMessage?: string;
  onRefresh: () => void;
  secretToMask?: string;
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

  const columns = useMemo(
    () => getSyncHistoryColumns((item) => setSelectedLogsItem(item)),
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
      {errorMessage ? (
        <Card>
          <CardContent className="py-6 text-center text-xs text-destructive">
            {errorMessage}
          </CardContent>
        </Card>
      ) : (
        <DataTable
          columns={columns}
          data={items}
          isLoading={isLoading}
          loadingRows={5}
          getRowId={(item) => item.id}
          initialPagination={{ pageIndex: 0, pageSize: 10 }}
          features={{
            enableSorting: true,
            enableHiding: true,
            enablePagination: true,
          }}
          toolbar={(table) => (
            <DataTableToolbar
              actions={
                <>
                  <DataTableViewOptions
                    table={table}
                    columnLabels={SYNC_COLUMN_LABELS}
                  />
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
                </>
              }
            >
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
            </DataTableToolbar>
          )}
          emptyState={
            <Empty className="py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <History />
                </EmptyMedia>
                <EmptyTitle>No synchronization runs yet</EmptyTitle>
                <EmptyDescription>
                  Click Synchronize now to start your first sync run.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          }
          footer={(table) =>
            items.length > 0 ? (
              <DataTablePagination
                table={table}
                pageSizeOptions={[10, 20, 50]}
                itemLabel="runs"
              />
            ) : null
          }
        />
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
                {formatSyncTimestamp(selectedLogsItem.started_at)}
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="max-h-80 space-y-0.5 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-100">
            {sanitizedDialogLogs.length > 0 ? (
              sanitizedDialogLogs.map((line, i) => (
                <div key={i} className="whitespace-pre-wrap break-all">
                  {line}
                </div>
              ))
            ) : (
              <div className="text-zinc-400">No log output recorded.</div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

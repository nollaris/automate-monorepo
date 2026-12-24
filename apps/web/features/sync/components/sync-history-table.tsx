"use client";

import React, { useMemo } from "react";
import type { SyncHistoryItem } from "@/lib/api/sync";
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { getSyncHistoryColumns, SYNC_COLUMN_LABELS } from "./columns";
import { History, RefreshCw } from "lucide-react";

interface SyncHistoryTableProps {
  items: SyncHistoryItem[];
  isLoading: boolean;
  isFetching: boolean;
  errorMessage?: string;
  onRefresh: () => void;
}

export function SyncHistoryTable({
  items,
  isLoading,
  isFetching,
  errorMessage,
  onRefresh,
}: SyncHistoryTableProps) {
  const columns = useMemo(() => getSyncHistoryColumns(), []);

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
                    <span>รีเฟรช</span>
                  </Button>
                </>
              }
            >
              <div className="flex min-w-0 items-center gap-2">
                <History className="size-4 shrink-0 text-muted-foreground" />
                <h2 id="sync-history-heading" className="text-sm font-semibold">
                  ประวัติการซิงก์ข้อมูล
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
                <EmptyTitle>ยังไม่มีประวัติการซิงก์ข้อมูล</EmptyTitle>
                <EmptyDescription>
                  กดปุ่ม ซิงก์ข้อมูลทันที ด้านบนเพื่อเริ่มทำงานครั้งแรก
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          }
          footer={(table) =>
            items.length > 0 ? (
              <DataTablePagination
                table={table}
                pageSizeOptions={[10, 20, 50]}
                itemLabel="รายการ"
              />
            ) : null
          }
        />
      )}
    </section>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { SyncHistoryItem } from "@/lib/api/sync";
import { parsePositiveIntParam, replaceUrlQuery } from "@/lib/url-state";
import { cn } from "@repo/ui/lib/utils";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DataTableToolbar,
  type PaginationState,
} from "@repo/ui/components/data-table";
import { DataTableShell } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { AlertTriangle, History, RefreshCw, Settings } from "lucide-react";
import { getSyncHistoryColumns, SYNC_COLUMN_LABELS } from "./columns";
import { DataTablePagination } from "@/components/data-table-pagination";
import { SyncTableViewOptions } from "./sync-table-controls";

interface SyncHistoryTableProps {
  items: SyncHistoryItem[];
  isLoading: boolean;
  isFetching: boolean;
  errorMessage?: string;
  hasCredentials?: boolean;
  onOpenSettings?: () => void;
  onRefresh: () => void;
}

const VALID_SYNC_LIMITS = [10, 20, 50] as const;

export function SyncHistoryTable({
  items,
  isLoading,
  isFetching,
  errorMessage,
  hasCredentials = true,
  onOpenSettings,
  onRefresh,
}: SyncHistoryTableProps) {
  const searchParams = useSearchParams();
  const columns = useMemo(() => getSyncHistoryColumns(), []);
  const [pagination, setPagination] = useState<PaginationState>(() => {
    const urlPage = parsePositiveIntParam(searchParams.get("page"), 1);
    const parsedLimit = Number(searchParams.get("limit"));
    const pageSize = (VALID_SYNC_LIMITS as readonly number[]).includes(
      parsedLimit,
    )
      ? parsedLimit
      : 10;
    return { pageIndex: urlPage - 1, pageSize };
  });

  useEffect(() => {
    const params = new URLSearchParams();
    if (pagination.pageIndex > 0)
      params.set("page", String(pagination.pageIndex + 1));
    if (pagination.pageSize !== 10)
      params.set("limit", String(pagination.pageSize));
    replaceUrlQuery("/sync", params);
  }, [pagination.pageIndex, pagination.pageSize]);

  return (
    <section
      aria-labelledby="sync-history-heading"
      className="min-w-0 space-y-3"
    >
      {errorMessage ? (
        <div className="rounded-[var(--radius-panel)] border border-border bg-card">
          <EmptyState
            icon={<AlertTriangle className="text-destructive" />}
            title="โหลดประวัติการซิงก์ไม่สำเร็จ"
            description={`${errorMessage} กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง`}
            action={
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
                <span>ลองใหม่อีกครั้ง</span>
              </Button>
            }
          />
        </div>
      ) : (
        <DataTableShell
          columns={columns}
          data={items}
          isLoading={isLoading}
          loadingRows={5}
          getRowId={(item) => item.id}
          pagination={pagination}
          onPaginationChange={setPagination}
          autoResetPageIndex={false}
          features={{
            enableSorting: true,
            enableHiding: true,
            enablePagination: true,
          }}
          toolbar={(table) => (
            <DataTableToolbar
              actions={
                <>
                  <SyncTableViewOptions
                    table={table}
                    columnLabels={SYNC_COLUMN_LABELS}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8"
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
                <h2
                  id="sync-history-heading"
                  className="truncate text-sm font-semibold"
                >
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
            <EmptyState
              icon={<History />}
              title="ยังไม่มีประวัติการซิงก์ข้อมูล"
              description={
                hasCredentials
                  ? "กดปุ่ม “ซิงก์ทันที” ด้านบนเพื่อเริ่มดึงข้อมูลครั้งแรก"
                  : "กรุณาตั้งค่าชื่อผู้ใช้และรหัสผ่านพอร์ทัลก่อนเริ่มซิงก์ข้อมูล"
              }
              action={
                !hasCredentials && onOpenSettings ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onOpenSettings}
                  >
                    <Settings data-icon="inline-start" />
                    <span>ตั้งค่าบัญชีพอร์ทัล</span>
                  </Button>
                ) : undefined
              }
            />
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

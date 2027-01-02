"use client";

import React from "react";
import type { TanStackTable } from "@repo/ui/components/data-table";
import { Button } from "@repo/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { cn } from "@repo/ui/lib/utils";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

export interface DataTablePaginationProps<TData = unknown> {
  table?: TanStackTable<TData>;
  page?: number;
  totalPages?: number;
  totalRecords?: number;
  visibleCount?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  isLoading?: boolean;
  itemLabel?: string;
  showRowSelection?: boolean;
  className?: string;
}

/**
 * Thai-localized pagination bar mirroring @repo/ui DataTablePagination API.
 * Supports both client-side TanStack table instances and manual server-side state.
 */
export function DataTablePagination<TData = unknown>({
  table,
  page: pageProp,
  totalPages: totalPagesProp,
  totalRecords,
  visibleCount: visibleCountProp,
  pageSize: pageSizeProp,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
  isLoading = false,
  itemLabel = "รายการ",
  showRowSelection = false,
  className,
}: DataTablePaginationProps<TData>) {
  const page =
    pageProp ?? (table ? table.getState().pagination.pageIndex + 1 : 1);
  const totalPages = Math.max(
    1,
    totalPagesProp ?? (table ? table.getPageCount() : 1),
  );
  const visibleCount =
    visibleCountProp ?? (table ? table.getRowModel().rows.length : 0);
  const total =
    totalRecords ??
    (table ? table.getFilteredRowModel().rows.length : visibleCount);
  const effectivePageSize =
    pageSizeProp ??
    (table
      ? table.getState().pagination.pageSize
      : page < totalPages && visibleCount > 0
        ? visibleCount
        : totalPages > 1
          ? Math.ceil(total / totalPages)
          : visibleCount);

  const startItem = visibleCount > 0 ? (page - 1) * effectivePageSize + 1 : 0;
  const endItem =
    visibleCount > 0 ? Math.min(total, startItem + visibleCount - 1) : 0;

  const canPrevious = table ? page > 1 || table.getCanPreviousPage() : page > 1;
  const canNext = table
    ? page < totalPages || table.getCanNextPage()
    : page < totalPages;

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (onPageChange) {
      onPageChange(clamped);
    } else if (table) {
      table.setPageIndex(clamped - 1);
    }
  };

  const handlePageSizeChange = (nextSize: number) => {
    if (onPageSizeChange) {
      onPageSizeChange(nextSize);
    } else if (table) {
      table.setPageSize(nextSize);
    }
  };

  const showPageSizeSelect =
    Boolean(pageSizeOptions && pageSizeOptions.length > 0) &&
    Boolean(onPageSizeChange || table);

  return (
    <div
      className={cn(
        "flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-muted-foreground">
        {showRowSelection && table ? (
          <span>
            เลือกแล้ว{" "}
            {table
              .getFilteredSelectedRowModel()
              .rows.length.toLocaleString("th-TH")}{" "}
            จาก{" "}
            {table.getFilteredRowModel().rows.length.toLocaleString("th-TH")}{" "}
            {itemLabel}
          </span>
        ) : visibleCount > 0 ? (
          <span>
            แสดง {startItem.toLocaleString("th-TH")}–
            {endItem.toLocaleString("th-TH")} จาก{" "}
            {total.toLocaleString("th-TH")} {itemLabel} (หน้า {page} จาก{" "}
            {totalPages})
          </span>
        ) : (
          <span>
            แสดง 0 จาก {total.toLocaleString("th-TH")} {itemLabel} (หน้า {page}{" "}
            จาก {totalPages})
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 self-end sm:self-auto">
        {showPageSizeSelect && pageSizeOptions && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">จำนวนต่อหน้า</span>
            <Select
              value={`${effectivePageSize}`}
              onValueChange={(val) => {
                if (val) handlePageSizeChange(Number(val));
              }}
            >
              <SelectTrigger
                aria-label="จำนวนแถวต่อหน้า"
                size="sm"
                className="w-16 text-xs"
              >
                <SelectValue>{effectivePageSize}</SelectValue>
              </SelectTrigger>
              <SelectContent side="top">
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={`${size}`}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            className="hidden sm:inline-flex"
            disabled={!canPrevious || isLoading}
            onClick={() => goToPage(1)}
            aria-label="ไปหน้าแรก"
            title="หน้าแรก"
          >
            <ChevronsLeft />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={!canPrevious || isLoading}
            onClick={() => goToPage(page - 1)}
            aria-label="หน้าก่อนหน้า"
            title="หน้าก่อนหน้า"
          >
            <ChevronLeft data-icon="inline-start" />
            <span>ก่อนหน้า</span>
          </Button>
          <span className="px-2 font-mono text-xs tabular-nums text-foreground">
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={!canNext || isLoading}
            onClick={() => goToPage(page + 1)}
            aria-label="หน้าถัดไป"
            title="หน้าถัดไป"
          >
            <span>ถัดไป</span>
            <ChevronRight data-icon="inline-end" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            className="hidden sm:inline-flex"
            disabled={!canNext || isLoading}
            onClick={() => goToPage(totalPages)}
            aria-label="ไปหน้าสุดท้าย"
            title="หน้าสุดท้าย"
          >
            <ChevronsRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import type { TanStackTable } from "@repo/ui/components/data-table";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  SlidersHorizontal,
} from "lucide-react";

interface SyncTableViewOptionsProps<TData> {
  table: TanStackTable<TData>;
  columnLabels?: Record<string, string>;
}

/**
 * Thai-localized column visibility menu for DataTable without modifying packages/ui.
 */
export function SyncTableViewOptions<TData>({
  table,
  columnLabels,
}: SyncTableViewOptionsProps<TData>) {
  const hideableColumns = table
    .getAllColumns()
    .filter(
      (column) =>
        typeof column.accessorFn !== "undefined" && column.getCanHide(),
    );

  if (hideableColumns.length === 0) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="แสดงหรือซ่อนคอลัมน์"
        render={<Button variant="outline" size="sm" className="h-8" />}
      >
        <SlidersHorizontal data-icon="inline-start" />
        <span>มุมมอง</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>แสดง/ซ่อนคอลัมน์</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {hideableColumns.map((column) => {
            const displayLabel =
              columnLabels?.[column.id] ??
              (typeof column.columnDef.header === "string"
                ? column.columnDef.header
                : column.id);
            return (
              <DropdownMenuCheckboxItem
                key={column.id}
                checked={column.getIsVisible()}
                onCheckedChange={(checked) =>
                  column.toggleVisibility(Boolean(checked))
                }
              >
                <span>{displayLabel}</span>
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface SyncTablePaginationProps<TData> {
  table: TanStackTable<TData>;
  pageSizeOptions?: number[];
  itemLabel?: string;
}

/**
 * Thai-localized pagination bar for DataTable without modifying packages/ui.
 */
export function SyncTablePagination<TData>({
  table,
  pageSizeOptions = [10, 20, 50],
  itemLabel = "รายการ",
}: SyncTablePaginationProps<TData>) {
  const page = table.getState().pagination.pageIndex + 1;
  const totalPages = Math.max(1, table.getPageCount());
  const visibleCount = table.getRowModel().rows.length;
  const total = table.getFilteredRowModel().rows.length;
  const pageSize = table.getState().pagination.pageSize;

  const startItem = visibleCount > 0 ? (page - 1) * pageSize + 1 : 0;
  const endItem =
    visibleCount > 0 ? Math.min(total, startItem + visibleCount - 1) : 0;

  const canPrevious = page > 1 || table.getCanPreviousPage();
  const canNext = page < totalPages || table.getCanNextPage();

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    table.setPageIndex(clamped - 1);
  };

  return (
    <div className="flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-muted-foreground">
        {visibleCount > 0 ? (
          <span>
            แสดง {startItem.toLocaleString("th-TH")}–{endItem.toLocaleString("th-TH")} จาก{" "}
            {total.toLocaleString("th-TH")} {itemLabel} (หน้า {page} จาก {totalPages})
          </span>
        ) : (
          <span>
            แสดง 0 จาก {total.toLocaleString("th-TH")} {itemLabel} (หน้า {page} จาก{" "}
            {totalPages})
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 self-end sm:self-auto">
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">จำนวนต่อหน้า</span>
          <Select
            value={`${pageSize}`}
            onValueChange={(val) => {
              if (val) table.setPageSize(Number(val));
            }}
          >
            <SelectTrigger
              aria-label="จำนวนแถวต่อหน้า"
              size="sm"
              className="w-16 text-xs"
            >
              <SelectValue>{pageSize}</SelectValue>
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

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            className="hidden sm:inline-flex"
            disabled={!canPrevious}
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
            disabled={!canPrevious}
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
            disabled={!canNext}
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
            disabled={!canNext}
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

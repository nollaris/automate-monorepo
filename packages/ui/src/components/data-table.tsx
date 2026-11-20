"use client";

import * as React from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type OnChangeFn,
  type Row,
  type SortingState,
  type Table as TanStackTable,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { Skeleton } from "./skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";
import {
  DEFAULT_DATA_TABLE_FEATURES,
  resolveDataTableFeatures,
  type DataTableFeatures,
} from "./data-table-features";

export type {
  ColumnDef,
  SortingState,
  VisibilityState,
  OnChangeFn,
  Row,
  Column,
  TanStackTable,
  DataTableFeatures,
};
export { DEFAULT_DATA_TABLE_FEATURES };

export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  getRowId?: (originalRow: TData, index: number) => string;
  onRowClick?: (row: TData, event: React.MouseEvent<HTMLTableRowElement>) => void;
  rowClassName?: (row: TData) => string | undefined;
  emptyState?: React.ReactNode;
  initialSorting?: SortingState;
  initialColumnVisibility?: VisibilityState;
  columnVisibility?: VisibilityState;
  onColumnVisibilityChange?: OnChangeFn<VisibilityState>;
  features?: DataTableFeatures;
  enableSorting?: boolean;
  manualSorting?: boolean;
  isLoading?: boolean;
  loadingRows?: number;
  toolbar?: (table: TanStackTable<TData>) => React.ReactNode;
  footer?: (table: TanStackTable<TData>) => React.ReactNode;
  className?: string;
  tableContainerClassName?: string;
  tableClassName?: string;
  headerClassName?: string;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  getRowId,
  onRowClick,
  rowClassName,
  emptyState,
  initialSorting = [],
  initialColumnVisibility = {},
  columnVisibility: controlledColumnVisibility,
  onColumnVisibilityChange,
  features,
  enableSorting,
  manualSorting,
  isLoading = false,
  loadingRows = 5,
  toolbar,
  footer,
  className,
  tableContainerClassName,
  tableClassName,
  headerClassName,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>(initialSorting);
  const [internalColumnVisibility, setInternalColumnVisibility] =
    React.useState<VisibilityState>(initialColumnVisibility);

  const resolvedFeatures = resolveDataTableFeatures(features, {
    enableSorting,
    manualSorting,
  });

  const columnVisibility =
    controlledColumnVisibility ?? internalColumnVisibility;

  const handleColumnVisibilityChange: OnChangeFn<VisibilityState> =
    onColumnVisibilityChange ?? setInternalColumnVisibility;

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    enableSorting: resolvedFeatures.enableSorting,
    enableHiding: resolvedFeatures.enableHiding,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel:
      resolvedFeatures.enableSorting && !resolvedFeatures.manualSorting
        ? getSortedRowModel()
        : undefined,
    manualSorting: resolvedFeatures.manualSorting,
  });

  const rows = table.getRowModel().rows;
  const visibleColumnCount = Math.max(table.getVisibleLeafColumns().length, 1);

  return (
    <div className={cn("w-full space-y-3", className)}>
      {toolbar?.(table)}

      <div
        className={cn(
          "overflow-hidden rounded-md border border-border bg-card",
          tableContainerClassName,
        )}
      >
        {!isLoading && rows.length === 0 && emptyState ? (
          emptyState
        ) : (
          <Table className={tableClassName}>
            <TableHeader className={headerClassName}>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow
                  key={headerGroup.id}
                  className="hover:bg-transparent border-b border-border"
                >
                  {headerGroup.headers.map((header) => {
                    const meta = header.column.columnDef.meta as
                      | { headerClassName?: string }
                      | undefined;
                    return (
                      <TableHead
                        key={header.id}
                        className={meta?.headerClassName}
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: loadingRows }).map((_, rowIdx) => (
                  <TableRow
                    key={`skeleton-${rowIdx}`}
                    aria-hidden="true"
                    className="hover:bg-transparent"
                  >
                    {table.getVisibleLeafColumns().map((col) => {
                      const meta = col.columnDef.meta as
                        | { cellClassName?: string }
                        | undefined;
                      return (
                        <TableCell key={col.id} className={meta?.cellClassName}>
                          <Skeleton className="h-4 w-full max-w-28" />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              ) : rows.length > 0 ? (
                rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    onClick={
                      onRowClick
                        ? (e) => onRowClick(row.original, e)
                        : undefined
                    }
                    className={cn(
                      onRowClick && "cursor-pointer",
                      rowClassName?.(row.original),
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta as
                        | { cellClassName?: string }
                        | undefined;
                      return (
                        <TableCell
                          key={cell.id}
                          className={meta?.cellClassName}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              ) : (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={visibleColumnCount}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No results.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {footer?.(table)}
    </div>
  );
}

export interface DataTableColumnHeaderProps<TData, TValue>
  extends React.HTMLAttributes<HTMLButtonElement> {
  column: Column<TData, TValue>;
  title: string;
}

export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <span className={className}>{title}</span>;
  }

  const sorted = column.getIsSorted();

  return (
    <button
      type="button"
      onClick={() => column.toggleSorting(sorted === "asc")}
      className={cn(
        "inline-flex items-center gap-1 -ml-1 px-1 py-0.5 rounded hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        className,
      )}
    >
      <span>{title}</span>
      {sorted === "asc" ? (
        <ArrowUp className="w-3 h-3 text-primary" />
      ) : sorted === "desc" ? (
        <ArrowDown className="w-3 h-3 text-primary" />
      ) : (
        <ArrowUpDown className="w-3 h-3 opacity-50" />
      )}
    </button>
  );
}

export interface DataTableViewOptionsProps<TData> {
  table: TanStackTable<TData>;
  columnLabels?: Record<string, string>;
  label?: string;
}

export function DataTableViewOptions<TData>({
  table,
  columnLabels,
  label = "Columns",
}: DataTableViewOptionsProps<TData>) {
  const hideableColumns = table
    .getAllColumns()
    .filter((column) => column.getCanHide());

  if (hideableColumns.length === 0) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Toggle columns"
        className="inline-flex items-center justify-center font-medium rounded-md transition-colors select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 px-2 py-1 text-xs gap-1.5 h-7 bg-card hover:bg-muted text-foreground border border-border"
      >
        <SlidersHorizontal className="w-3 h-3 text-muted-foreground" />
        <span>{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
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
              onCheckedChange={(checked) => column.toggleVisibility(!!checked)}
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

export interface DataTablePaginationProps {
  page: number;
  totalPages: number;
  totalRecords?: number;
  visibleCount: number;
  onPageChange?: (page: number) => void;
  isLoading?: boolean;
  itemLabel?: string;
  className?: string;
}

export function DataTablePagination({
  page,
  totalPages,
  totalRecords,
  visibleCount,
  onPageChange,
  isLoading = false,
  itemLabel = "items",
  className,
}: DataTablePaginationProps) {
  const total = totalRecords ?? visibleCount;

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs",
        className,
      )}
    >
      <div className="text-muted-foreground text-[11px] font-mono">
        Showing {visibleCount} of {total.toLocaleString()} {itemLabel} (Page{" "}
        {page} of {totalPages})
      </div>

      <div className="flex items-center gap-1.5 self-end sm:self-auto">
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange?.(page - 1)}
          aria-label="Previous page"
          title="Previous page"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Previous</span>
        </Button>
        <span className="font-mono text-xs px-2 text-foreground">
          {page} / {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange?.(page + 1)}
          aria-label="Next page"
          title="Next page"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

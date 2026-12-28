"use client";

import * as React from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type ColumnFiltersState,
  type OnChangeFn,
  type PaginationState,
  type Row,
  type RowSelectionState,
  type SortingState,
  type Table as TanStackTable,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  EyeOff,
  PlusCircle,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "../lib/utils";
import { Badge } from "./badge";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";
import { Separator } from "./separator";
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
  ColumnFiltersState,
  PaginationState,
  RowSelectionState,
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
  onRowClick?: (
    row: TData,
    event: React.MouseEvent<HTMLTableRowElement>,
  ) => void;
  rowClassName?: (row: TData) => string | undefined;
  emptyState?: React.ReactNode;
  initialSorting?: SortingState;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  initialColumnVisibility?: VisibilityState;
  columnVisibility?: VisibilityState;
  onColumnVisibilityChange?: OnChangeFn<VisibilityState>;
  initialColumnFilters?: ColumnFiltersState;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
  globalFilter?: string;
  onGlobalFilterChange?: OnChangeFn<string>;
  initialPagination?: PaginationState;
  pagination?: PaginationState;
  onPaginationChange?: OnChangeFn<PaginationState>;
  pageCount?: number;
  rowCount?: number;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  features?: DataTableFeatures;
  enableSorting?: boolean;
  manualSorting?: boolean;
  manualFiltering?: boolean;
  manualPagination?: boolean;
  autoResetPageIndex?: boolean;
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
  sorting: controlledSorting,
  onSortingChange,
  initialColumnVisibility = {},
  columnVisibility: controlledColumnVisibility,
  onColumnVisibilityChange,
  initialColumnFilters = [],
  columnFilters: controlledColumnFilters,
  onColumnFiltersChange,
  globalFilter: controlledGlobalFilter,
  onGlobalFilterChange,
  initialPagination = { pageIndex: 0, pageSize: 20 },
  pagination: controlledPagination,
  onPaginationChange,
  pageCount,
  rowCount,
  rowSelection: controlledRowSelection,
  onRowSelectionChange,
  features,
  enableSorting,
  manualSorting,
  manualFiltering,
  manualPagination,
  autoResetPageIndex,
  isLoading = false,
  loadingRows = 5,
  toolbar,
  footer,
  className,
  tableContainerClassName,
  tableClassName,
  headerClassName,
}: DataTableProps<TData, TValue>) {
  const [internalSorting, setInternalSorting] =
    React.useState<SortingState>(initialSorting);
  const [internalColumnVisibility, setInternalColumnVisibility] =
    React.useState<VisibilityState>(initialColumnVisibility);
  const [internalColumnFilters, setInternalColumnFilters] =
    React.useState<ColumnFiltersState>(initialColumnFilters);
  const [internalGlobalFilter, setInternalGlobalFilter] = React.useState("");
  const [internalPagination, setInternalPagination] =
    React.useState<PaginationState>(initialPagination);
  const [internalRowSelection, setInternalRowSelection] =
    React.useState<RowSelectionState>({});

  const resolvedFeatures = resolveDataTableFeatures(features, {
    enableSorting,
    manualSorting,
    manualFiltering,
    manualPagination,
  });

  const sorting = controlledSorting ?? internalSorting;
  const columnVisibility =
    controlledColumnVisibility ?? internalColumnVisibility;
  const columnFilters = controlledColumnFilters ?? internalColumnFilters;
  const globalFilter = controlledGlobalFilter ?? internalGlobalFilter;
  const pagination = controlledPagination ?? internalPagination;
  const rowSelection = controlledRowSelection ?? internalRowSelection;

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: {
      sorting,
      columnVisibility,
      columnFilters,
      globalFilter,
      pagination,
      rowSelection,
    },
    onSortingChange: onSortingChange ?? setInternalSorting,
    onColumnVisibilityChange:
      onColumnVisibilityChange ?? setInternalColumnVisibility,
    onColumnFiltersChange: onColumnFiltersChange ?? setInternalColumnFilters,
    onGlobalFilterChange: onGlobalFilterChange ?? setInternalGlobalFilter,
    onPaginationChange: onPaginationChange ?? setInternalPagination,
    onRowSelectionChange: onRowSelectionChange ?? setInternalRowSelection,
    enableSorting: resolvedFeatures.enableSorting,
    enableHiding: resolvedFeatures.enableHiding,
    enableRowSelection: resolvedFeatures.enableRowSelection,
    manualSorting: resolvedFeatures.manualSorting,
    manualFiltering: resolvedFeatures.manualFiltering,
    manualPagination: resolvedFeatures.manualPagination,
    autoResetPageIndex,
    pageCount,
    rowCount,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel:
      resolvedFeatures.enableSorting && !resolvedFeatures.manualSorting
        ? getSortedRowModel()
        : undefined,
    getFilteredRowModel:
      resolvedFeatures.enableFiltering && !resolvedFeatures.manualFiltering
        ? getFilteredRowModel()
        : undefined,
    getPaginationRowModel:
      resolvedFeatures.enablePagination && !resolvedFeatures.manualPagination
        ? getPaginationRowModel()
        : undefined,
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
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header) => {
                    const meta = header.column.columnDef.meta as
                      { headerClassName?: string } | undefined;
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
                        { cellClassName?: string } | undefined;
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
                        { cellClassName?: string } | undefined;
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
                    ไม่พบข้อมูล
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

export interface DataTableColumnHeaderProps<
  TData,
  TValue,
> extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<TData, TValue>;
  title: string;
}

export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <div className={cn(className)}>{title}</div>;
  }

  const sorted = column.getIsSorted();
  const canHide = column.getCanHide();

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2.5 h-7 px-2 data-popup-open:bg-accent"
            />
          }
        >
          <span>{title}</span>
          {sorted === "desc" ? (
            <ArrowDown data-icon="inline-end" className="text-primary" />
          ) : sorted === "asc" ? (
            <ArrowUp data-icon="inline-end" className="text-primary" />
          ) : (
            <ChevronsUpDown data-icon="inline-end" className="opacity-60" />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={() => column.toggleSorting(false)}>
            <ArrowUp className="text-muted-foreground" />
            <span>น้อยไปมาก</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => column.toggleSorting(true)}>
            <ArrowDown className="text-muted-foreground" />
            <span>มากไปน้อย</span>
          </DropdownMenuItem>
          {canHide && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => column.toggleVisibility(false)}>
                <EyeOff className="text-muted-foreground" />
                <span>ซ่อนคอลัมน์</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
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
  label = "คอลัมน์",
}: DataTableViewOptionsProps<TData>) {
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
        aria-label="เลือกคอลัมน์ที่แสดง"
        render={<Button variant="outline" size="sm" className="ml-auto h-8" />}
      >
        <SlidersHorizontal data-icon="inline-start" />
        <span>{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>เลือกคอลัมน์ที่แสดง</DropdownMenuLabel>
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
                  column.toggleVisibility(!!checked)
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

export interface DataTableFacetedFilterOption {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface DataTableFacetedFilterProps {
  title: string;
  options: DataTableFacetedFilterOption[];
  value?: string[];
  onChange: (nextValues: string[]) => void;
}

export function DataTableFacetedFilter({
  title,
  options,
  value = [],
  onChange,
}: DataTableFacetedFilterProps) {
  const selectedSet = new Set(value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm" className="h-8 border-dashed" />
        }
      >
        <PlusCircle data-icon="inline-start" />
        <span>{title}</span>
        {selectedSet.size > 0 && (
          <>
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Badge variant="secondary" className="rounded-sm px-1 font-normal">
              {selectedSet.size}
            </Badge>
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{title}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {options.map((opt) => {
            const Icon = opt.icon;
            const isSelected = selectedSet.has(opt.value);
            return (
              <DropdownMenuCheckboxItem
                key={opt.value}
                checked={isSelected}
                onCheckedChange={(checked) => {
                  const next = new Set(selectedSet);
                  if (checked) {
                    next.add(opt.value);
                  } else {
                    next.delete(opt.value);
                  }
                  onChange(Array.from(next));
                }}
              >
                {Icon && <Icon className="text-muted-foreground" />}
                <span>{opt.label}</span>
              </DropdownMenuCheckboxItem>
            );
          })}
          {selectedSet.size > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="justify-center text-center"
                onClick={() => onChange([])}
              >
                ล้างตัวกรอง
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface DataTableToolbarProps {
  children?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function DataTableToolbar({
  children,
  actions,
  className,
}: DataTableToolbarProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex flex-1 flex-wrap items-center gap-2">{children}</div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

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
      <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-muted-foreground">
        {showRowSelection && table ? (
          <span>
            เลือกแล้ว {table.getFilteredSelectedRowModel().rows.length} จาก{" "}
            {table.getFilteredRowModel().rows.length} รายการ
          </span>
        ) : visibleCount > 0 ? (
          <span>
            แสดง {startItem.toLocaleString("th-TH")}–
            {endItem.toLocaleString("th-TH")} จาก{" "}
            {total.toLocaleString("th-TH")} {itemLabel} (หน้า {page}/
            {totalPages})
          </span>
        ) : (
          <span>
            แสดง 0 จาก {total.toLocaleString("th-TH")} {itemLabel} (หน้า {page}/
            {totalPages})
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 self-end sm:self-auto">
        {showPageSizeSelect && pageSizeOptions && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">แถวต่อหน้า</span>
            <Select
              value={`${effectivePageSize}`}
              onValueChange={(val) => {
                if (val) handlePageSizeChange(Number(val));
              }}
            >
              <SelectTrigger
                aria-label="แถวต่อหน้า"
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
            className="hidden lg:inline-flex"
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
            className="hidden lg:inline-flex"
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

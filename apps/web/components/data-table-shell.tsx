"use client";

import React from "react";
import {
  DataTable,
  type DataTableProps,
} from "@repo/ui/components/data-table";
import { cn } from "@repo/ui/lib/utils";

export interface DataTableShellProps<TData, TValue> extends DataTableProps<
  TData,
  TValue
> {
  isUrgentRow?: (row: TData) => boolean;
}

/**
 * Ledger-styled wrapper around @repo/ui DataTable without modifying packages/ui.
 * Applies crisp 2px panel borders, muted table headers, dense rows, and optional urgent row highlighting.
 */
export function DataTableShell<TData, TValue>({
  isUrgentRow,
  rowClassName,
  tableContainerClassName,
  headerClassName,
  tableClassName,
  ...props
}: DataTableShellProps<TData, TValue>) {
  return (
    <DataTable
      {...props}
      tableContainerClassName={cn(
        "rounded-[var(--radius-panel)] border border-border bg-card overflow-x-auto",
        tableContainerClassName,
      )}
      headerClassName={cn(
        "bg-muted/60 [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground",
        headerClassName,
      )}
      tableClassName={cn(
        "tabular-nums [&_td]:py-2.5 [&_th]:py-2",
        tableClassName,
      )}
      rowClassName={(row) =>
        cn(
          isUrgentRow?.(row) &&
            "border-l-2 border-l-status-urgent bg-status-urgent-soft/30",
          rowClassName?.(row),
        )
      }
    />
  );
}


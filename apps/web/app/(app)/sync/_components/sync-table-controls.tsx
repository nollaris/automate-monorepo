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

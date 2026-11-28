import type { TableOptions } from "@tanstack/react-table";

/**
 * Shared feature flags for `<DataTable />` powered by `@tanstack/react-table` v8.
 * Centralizes sorting, filtering, column visibility, pagination, and row selection.
 */
export interface DataTableFeatures {
  enableSorting?: boolean;
  manualSorting?: boolean;
  enableFiltering?: boolean;
  manualFiltering?: boolean;
  enableHiding?: boolean;
  enablePagination?: boolean;
  manualPagination?: boolean;
  enableRowSelection?: boolean;
}

export const DEFAULT_DATA_TABLE_FEATURES: Required<DataTableFeatures> = {
  enableSorting: true,
  manualSorting: false,
  enableFiltering: false,
  manualFiltering: false,
  enableHiding: true,
  enablePagination: false,
  manualPagination: false,
  enableRowSelection: false,
};

export function resolveDataTableFeatures(
  features?: DataTableFeatures,
  overrides?: Pick<
    Partial<TableOptions<unknown>>,
    "enableSorting" | "manualSorting" | "manualFiltering" | "manualPagination"
  >,
): Required<DataTableFeatures> {
  return {
    enableSorting:
      overrides?.enableSorting ??
      features?.enableSorting ??
      DEFAULT_DATA_TABLE_FEATURES.enableSorting,
    manualSorting:
      overrides?.manualSorting ??
      features?.manualSorting ??
      DEFAULT_DATA_TABLE_FEATURES.manualSorting,
    enableFiltering:
      features?.enableFiltering ?? DEFAULT_DATA_TABLE_FEATURES.enableFiltering,
    manualFiltering:
      overrides?.manualFiltering ??
      features?.manualFiltering ??
      DEFAULT_DATA_TABLE_FEATURES.manualFiltering,
    enableHiding:
      features?.enableHiding ?? DEFAULT_DATA_TABLE_FEATURES.enableHiding,
    enablePagination:
      features?.enablePagination ??
      DEFAULT_DATA_TABLE_FEATURES.enablePagination,
    manualPagination:
      overrides?.manualPagination ??
      features?.manualPagination ??
      DEFAULT_DATA_TABLE_FEATURES.manualPagination,
    enableRowSelection:
      features?.enableRowSelection ??
      DEFAULT_DATA_TABLE_FEATURES.enableRowSelection,
  };
}

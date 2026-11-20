import type { TableOptions } from "@tanstack/react-table";

/**
 * Shared feature flags for `<DataTable />` powered by `@tanstack/react-table` v8.
 * Centralizes sorting, column visibility, and pagination behavior across tables.
 */
export interface DataTableFeatures {
  enableSorting?: boolean;
  manualSorting?: boolean;
  enableHiding?: boolean;
  enablePagination?: boolean;
}

export const DEFAULT_DATA_TABLE_FEATURES: Required<DataTableFeatures> = {
  enableSorting: true,
  manualSorting: false,
  enableHiding: true,
  enablePagination: false,
};

export function resolveDataTableFeatures(
  features?: DataTableFeatures,
  overrides?: Pick<Partial<TableOptions<unknown>>, "enableSorting" | "manualSorting">,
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
    enableHiding:
      features?.enableHiding ?? DEFAULT_DATA_TABLE_FEATURES.enableHiding,
    enablePagination:
      features?.enablePagination ?? DEFAULT_DATA_TABLE_FEATURES.enablePagination,
  };
}

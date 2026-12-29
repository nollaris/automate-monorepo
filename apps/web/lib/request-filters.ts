export const VALID_SCOPES = [
  "all",
  "ad",
  "email",
  "internet",
  "webapp",
  "vpn",
] as const;

export const VALID_SORTS = [
  "ref_no_asc",
  "ref_no_desc",
  "created_at_desc",
  "created_at_asc",
] as const;

export type RequestScopeFilter = (typeof VALID_SCOPES)[number];
export type RequestSortOption = (typeof VALID_SORTS)[number];

export function parseRequestScope(raw: string | undefined): RequestScopeFilter {
  return raw && (VALID_SCOPES as readonly string[]).includes(raw)
    ? (raw as RequestScopeFilter)
    : "all";
}

export function parseRequestSortOption(
  raw: string | undefined,
): RequestSortOption {
  return raw && (VALID_SORTS as readonly string[]).includes(raw)
    ? (raw as RequestSortOption)
    : "ref_no_asc";
}

export function parseRequestSort(sortOption: RequestSortOption): {
  sortBy: string;
  order: "asc" | "desc";
} {
  switch (sortOption) {
    case "ref_no_desc":
      return { sortBy: "ref_no", order: "desc" };
    case "created_at_desc":
      return { sortBy: "created_at", order: "desc" };
    case "created_at_asc":
      return { sortBy: "created_at", order: "asc" };
    case "ref_no_asc":
    default:
      return { sortBy: "ref_no", order: "asc" };
  }
}

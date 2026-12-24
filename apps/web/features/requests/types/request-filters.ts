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

"use client";

import { useCallback, useEffect, useState } from "react";
import { useDebounce } from "use-debounce";
import { replaceUrlQuery } from "@/lib/url-state";

export interface UseUrlDebouncedSearchOptions {
  basePath: string;
  initialSearch: string;
  buildParams: (search: string) => URLSearchParams;
  debounceMs?: number;
}

/**
 * Manages a debounced search string synchronized with the current URL query string.
 */
export function useUrlDebouncedSearch({
  basePath,
  initialSearch,
  buildParams,
  debounceMs = 300,
}: UseUrlDebouncedSearchOptions) {
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch] = useDebounce(search, debounceMs);

  useEffect(() => {
    replaceUrlQuery(basePath, buildParams(debouncedSearch));
  }, [basePath, buildParams, debouncedSearch]);

  const flushSearchToUrl = useCallback(() => {
    replaceUrlQuery(basePath, buildParams(search));
  }, [basePath, buildParams, search]);

  return {
    search,
    setSearch,
    debouncedSearch,
    flushSearchToUrl,
  };
}

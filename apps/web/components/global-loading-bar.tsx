"use client";

import React from "react";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";

/**
 * Global top-edge loading indicator for active React Query fetches & mutations.
 */
export function GlobalLoadingBar() {
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const isActive = isFetching > 0 || isMutating > 0;

  if (!isActive) return null;

  return (
    <div
      role="progressbar"
      aria-label="Loading data"
      aria-busy="true"
      className="fixed top-0 left-0 right-0 z-50 h-0.5 bg-primary/20 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-1/3 bg-primary animate-pulse rounded-r-full" />
    </div>
  );
}

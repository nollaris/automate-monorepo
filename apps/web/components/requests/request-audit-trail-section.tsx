"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { requestService } from "@/lib/api/requests";
import { requestKeys } from "@/lib/query-keys";
import type { RequestAuditTrailItem } from "@/types/domain";
import { cn } from "@repo/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { AuditTrailCard } from "./audit-trail-card";

interface RequestAuditTrailSectionProps {
  refNo: string;
  initialAuditTrails?: RequestAuditTrailItem[];
  sortOrder?: "asc" | "desc";
  scrollable?: boolean;
}

export function RequestAuditTrailSection({
  refNo,
  initialAuditTrails,
  sortOrder = "desc",
  scrollable = true,
}: RequestAuditTrailSectionProps) {
  const [isStatusHistoryOpen, setIsStatusHistoryOpen] = useState(true);

  const auditTrailsQuery = useQuery({
    queryKey: requestKeys.auditTrails(refNo),
    queryFn: ({ signal }) => requestService.getAuditTrails(refNo, signal),
    initialData: initialAuditTrails,
    enabled: Boolean(refNo),
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const auditTrails: RequestAuditTrailItem[] = Array.isArray(
    auditTrailsQuery.data,
  )
    ? auditTrailsQuery.data
    : [];
  const auditTrailsLoading = auditTrailsQuery.isLoading;

  return (
    <section className="w-full overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
      <button
        type="button"
        onClick={() => setIsStatusHistoryOpen((prev) => !prev)}
        aria-expanded={isStatusHistoryOpen}
        className="flex w-full items-center justify-between gap-2 px-5 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="flex items-center gap-2">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            ประวัติสถานะ
          </h2>
          {!auditTrailsLoading && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {auditTrails.length}
            </span>
          )}
        </div>
        <ChevronDown
          className={cn(
            "size-4 text-muted-foreground transition-transform duration-200",
            isStatusHistoryOpen && "rotate-180",
          )}
        />
      </button>

      {isStatusHistoryOpen && (
        <div className="border-t border-border p-4 sm:p-5">
          <AuditTrailCard
            auditTrails={auditTrails}
            isLoading={auditTrailsLoading}
            embedded
            sortOrder={sortOrder}
            scrollable={scrollable}
          />
        </div>
      )}
    </section>
  );
}

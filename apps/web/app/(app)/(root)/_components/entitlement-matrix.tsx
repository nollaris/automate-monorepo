"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import type { EntitlementCounts } from "@/lib/api";
import type { RequestRecord } from "@/types";
import { ENTITLEMENT_SCOPES } from "@/components/scope-badges";
import { cn } from "@repo/ui/lib/utils";
import { ArrowUpRight } from "lucide-react";

interface EntitlementMatrixProps {
  total: number;
  entitlementCounts?: EntitlementCounts;
  records: RequestRecord[];
}

const SCOPE_BAR_CLASSES: Record<string, string> = {
  ad: "bg-blue-600 dark:bg-blue-500",
  email: "bg-violet-600 dark:bg-violet-500",
  internet: "bg-emerald-600 dark:bg-emerald-500",
  webapp: "bg-amber-600 dark:bg-amber-500",
  vpn: "bg-rose-600 dark:bg-rose-500",
};

export function EntitlementMatrix({
  total,
  entitlementCounts,
  records,
}: EntitlementMatrixProps) {
  const items = useMemo(() => {
    const counts: Record<string, number> = entitlementCounts
      ? {
          ad: entitlementCounts.ad,
          email: entitlementCounts.mailbox,
          internet: entitlementCounts.internet,
          webapp: entitlementCounts.webapp,
          vpn: entitlementCounts.vpn,
        }
      : {
          ad: 0,
          email: 0,
          internet: 0,
          webapp: 0,
          vpn: 0,
        };

    if (!entitlementCounts) {
      for (const r of records) {
        for (const scope of ENTITLEMENT_SCOPES) {
          const val = r[scope.recordKey];
          if (typeof val === "string" && val.trim().toUpperCase() === "Y") {
            counts[scope.id] = (counts[scope.id] ?? 0) + 1;
          }
        }
      }
    }

    const base = Math.max(entitlementCounts ? total : records.length, 1);

    return ENTITLEMENT_SCOPES.map((scope) => {
      const count = counts[scope.id] ?? 0;
      const pct = Math.round((count / base) * 100);
      return {
        ...scope,
        count,
        pct,
      };
    });
  }, [entitlementCounts, records, total]);

  return (
    <section
      aria-label="IT entitlement demand"
      className="flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Entitlement demand
          </h2>
          <p className="text-xs text-muted-foreground">
            Select a service scope to filter the active queue
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {total.toLocaleString()} total
        </span>
      </div>

      <div className="mt-4 space-y-2">
        {items.map((item) => {
          const Icon = item.Icon;
          return (
            <Link
              key={item.id}
              href={`/requests?scope=${item.id}`}
              className="group block rounded-lg border border-transparent px-2.5 py-2 transition-colors hover:border-border hover:bg-muted/40"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-foreground">
                  <Icon className={cn("size-3.5 shrink-0", item.iconClass)} />
                  <span>{item.detailLabel}</span>
                  <ArrowUpRight className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </span>
                <span className="font-mono tabular-nums text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {item.count.toLocaleString()}
                  </span>{" "}
                  ({item.pct}%)
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    SCOPE_BAR_CLASSES[item.id] ?? "bg-primary",
                  )}
                  style={{ width: `${Math.min(item.pct, 100)}%` }}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

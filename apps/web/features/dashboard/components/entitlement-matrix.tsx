import React from "react";
import Link from "next/link";
import type { EntitlementCounts } from "@/lib/api/requests";
import type { RequestRecord } from "@/types/domain";
import { ENTITLEMENT_SCOPES } from "@/components/scope-badges";

interface EntitlementMatrixProps {
  total: number;
  entitlementCounts?: EntitlementCounts;
  records: RequestRecord[];
}

export function EntitlementMatrix({
  total,
  entitlementCounts,
  records,
}: EntitlementMatrixProps) {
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

  const items = ENTITLEMENT_SCOPES.map((scope) => {
    const count = counts[scope.id] ?? 0;
    const pct = Math.round((count / base) * 100);
    return {
      id: scope.id,
      label: scope.detailLabel,
      count,
      pct,
    };
  }).sort((a, b) => b.count - a.count);

  return (
    <section
      aria-label="สิทธิ์ที่ขอบ่อย"
      className="rounded-xl border border-border bg-card px-6 py-5"
    >
      <h2 className="text-base font-semibold text-foreground">
        สิทธิ์ที่ขอบ่อย
      </h2>

      <div className="mt-4 space-y-2">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/requests?scope=${item.id}`}
            className="flex min-h-11 flex-col justify-center rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-foreground">{item.label}</span>
              <span className="tabular-nums text-muted-foreground">
                <span className="font-medium text-foreground">
                  {item.count.toLocaleString()}
                </span>{" "}
                ({item.pct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.min(item.pct, 100)}%` }}
              />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

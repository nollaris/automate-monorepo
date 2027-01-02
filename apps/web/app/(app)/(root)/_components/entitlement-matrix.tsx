import React from "react";
import Link from "next/link";
import type { EntitlementCounts } from "@/lib/api/requests";
import type { RequestRecord } from "@/types/domain";
import {
  ENTITLEMENT_SCOPES,
  type EntitlementScopeKey,
} from "@/components/scope-badges";
import { cn } from "@repo/ui/lib/utils";

interface EntitlementMatrixProps {
  total: number;
  pending?: number;
  pendingUsernameCount?: number;
  entitlementCounts?: EntitlementCounts;
  pendingEntitlementCounts?: EntitlementCounts;
  records: RequestRecord[];
}

const SCOPE_BAR_CLASS: Record<EntitlementScopeKey, string> = {
  ad: "bg-blue-600 dark:bg-blue-400",
  email: "bg-violet-600 dark:bg-violet-400",
  internet: "bg-emerald-600 dark:bg-emerald-400",
  webapp: "bg-amber-500 dark:bg-amber-400",
  vpn: "bg-rose-600 dark:bg-rose-400",
};

export function EntitlementMatrix({
  total,
  pending,
  pendingUsernameCount,
  entitlementCounts,
  pendingEntitlementCounts,
  records,
}: EntitlementMatrixProps) {
  const usingPending = Boolean(pendingEntitlementCounts);
  const activeCounts = pendingEntitlementCounts ?? entitlementCounts;
  const pendingDisplayTotal = pendingUsernameCount ?? pending ?? 0;

  const counts: Record<string, number> = activeCounts
    ? {
        ad: activeCounts.ad,
        email: activeCounts.mailbox,
        internet: activeCounts.internet,
        webapp: activeCounts.webapp,
        vpn: activeCounts.vpn,
      }
    : {
        ad: 0,
        email: 0,
        internet: 0,
        webapp: 0,
        vpn: 0,
      };

  const fallbackRecords = usingPending
    ? records.filter((r) => (r["ประเภทการขอ"] || "").trim() === "ขอ Username")
    : records;

  if (!activeCounts) {
    for (const r of fallbackRecords) {
      for (const scope of ENTITLEMENT_SCOPES) {
        const val = r[scope.recordKey];
        if (typeof val === "string" && val.trim().toUpperCase() === "Y") {
          counts[scope.id] = (counts[scope.id] ?? 0) + 1;
        }
      }
    }
  }

  const denominator = activeCounts
    ? usingPending
      ? pendingDisplayTotal
      : total
    : fallbackRecords.length;
  const base = Math.max(denominator, 1);

  const items = ENTITLEMENT_SCOPES.map((scope) => {
    const count = counts[scope.id] ?? 0;
    const pct = denominator > 0 ? Math.round((count / base) * 100) : 0;
    return {
      id: scope.id,
      label: scope.detailLabel,
      iconClass: scope.iconClass,
      Icon: scope.Icon,
      barClass: SCOPE_BAR_CLASS[scope.id],
      count,
      pct,
    };
  }).sort((a, b) => b.count - a.count);

  return (
    <section
      aria-label="สัดส่วนสิทธิ์ที่ขอ"
      className="rounded-xl border border-border bg-card px-6 py-5"
    >
      <div className="space-y-0.5">
        <h2 className="text-base font-semibold text-foreground">
          {usingPending ? "สิทธิ์ในคิวรอดำเนินการ" : "สัดส่วนสิทธิ์ที่ขอ"}
        </h2>
        <p className="text-[11px] text-muted-foreground">
          {usingPending
            ? `จากคำขอ Username ค้าง ${pendingDisplayTotal.toLocaleString("th-TH")} รายการ · คลิกเพื่อกรองคิว`
            : `จากคำขอทั้งหมด ${total.toLocaleString("th-TH")} รายการ · คลิกเพื่อดูคิวค้าง`}
        </p>
      </div>

      {denominator === 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">
          {usingPending ? "ไม่มีคำขอ Username ค้างในคิว" : "ยังไม่มีคำขอในระบบ"}
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {items.map(({ id, label, iconClass, Icon, barClass, count, pct }) => (
            <Link
              key={id}
              href={`/requests?scope=${id}`}
              className="flex min-h-11 flex-col justify-center rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/50"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                  <Icon
                    className={cn("size-3.5 shrink-0", iconClass)}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {count.toLocaleString("th-TH")}
                  </span>{" "}
                  ({pct}%)
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full transition-all", barClass)}
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

import React from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { formatThaiDateTime } from "@/lib/date";
import { getAuditActionLabel } from "@/lib/display-labels";
import { cn } from "@repo/ui/lib/utils";
import { getDashboardRecentLogs } from "../_lib/dashboard-service";

function getLogStatusDot(status: string): string {
  switch (status.toLowerCase()) {
    case "success":
      return "bg-emerald-500";
    case "failed":
    case "error":
      return "bg-destructive";
    default:
      return "bg-amber-500";
  }
}

export async function RecentAuditLogs() {
  const user = await getServerCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "audit")) {
    return null;
  }

  const overview = await getDashboardRecentLogs(user);
  if (!overview) {
    return null;
  }

  const { logs, error } = overview;

  return (
    <section
      aria-label="กิจกรรมล่าสุด"
      className="rounded-xl border border-border bg-card px-6 py-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">
          กิจกรรมล่าสุด
        </h2>
        <Link
          href="/logs"
          className="inline-flex min-h-9 items-center gap-0.5 text-xs font-medium text-primary hover:underline"
        >
          ดูทั้งหมด
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-3">
        {error ? (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs text-destructive">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>ไม่สามารถโหลดบันทึกการใช้งานได้</span>
          </div>
        ) : logs.length === 0 ? (
          <p className="py-2 text-xs text-muted-foreground">
            ยังไม่มีบันทึกการใช้งานล่าสุด
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {logs.map((log) => (
              <li key={log.id} className="py-2.5 first:pt-1 last:pb-0">
                <div className="flex items-start gap-2 text-xs">
                  <span
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      getLogStatusDot(log.status),
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate font-medium text-foreground">
                      {getAuditActionLabel(log.action)}
                      {log.target_id ? (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {log.target_id}
                        </span>
                      ) : null}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-x-2 text-[11px] text-muted-foreground">
                      <span className="truncate">{log.username || "-"}</span>
                      <span className="shrink-0 tabular-nums">
                        {formatThaiDateTime(log.timestamp)}
                      </span>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

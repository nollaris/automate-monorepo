import React from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { formatThaiDateTime } from "@/lib/date";
import { getSyncScopeLabel } from "@/lib/display-labels";
import { cn } from "@repo/ui/lib/utils";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { getDashboardSyncOverview } from "../_lib/dashboard-service";

function getSyncStatusMeta(status: string): {
  tone: StatusTone;
  label: string;
} {
  switch (status.toLowerCase()) {
    case "completed":
      return { tone: "done", label: "สำเร็จ" };
    case "error":
    case "failed":
      return { tone: "rejected", label: "ล้มเหลว" };
    case "cancelled":
      return { tone: "neutral", label: "ยกเลิก" };
    default:
      return { tone: "pending", label: "กำลังทำงาน" };
  }
}

export async function DashboardOperations() {
  const user = await getServerCurrentUser();
  if (!user || user.role !== "admin") {
    return null;
  }

  const overview = await getDashboardSyncOverview(user);
  if (!overview) {
    return null;
  }

  const { queue, queueError, history, historyError } = overview;

  return (
    <section
      aria-label="สถานะการซิงก์และคิวงาน"
      className="rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-base font-semibold text-foreground">
          สถานะการซิงก์
        </h2>
        <Link
          href="/sync"
          className="inline-flex min-h-9 items-center gap-0.5 text-xs font-medium text-primary hover:underline"
        >
          ไปหน้าซิงก์
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Worker & Queue summary */}
      <div className="mt-3 rounded-[var(--radius-panel)] border border-border bg-muted/40 px-3 py-2.5 text-xs">
        {queueError || !queue ? (
          <div className="flex items-center gap-2 text-status-pending">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>ไม่สามารถตรวจสอบสถานะ Worker ได้</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  queue.worker_alive ? "bg-status-done" : "bg-status-rejected",
                )}
                aria-hidden="true"
              />
              <span className="font-medium text-foreground">
                Worker: {queue.worker_alive ? "ทำงานปกติ" : "หยุดทำงาน"}
              </span>
            </span>
            <span className="flex items-center gap-3 tabular-nums text-muted-foreground">
              <span>
                กำลังทำ{" "}
                <span className="font-medium text-foreground">
                  {queue.active.toLocaleString("th-TH")}
                </span>
              </span>
              <span>
                รอ{" "}
                <span className="font-medium text-foreground">
                  {queue.waiting.toLocaleString("th-TH")}
                </span>
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Recent 3 sync history entries */}
      <div className="mt-3">
        {historyError ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-panel)] border border-status-rejected-border bg-status-rejected-soft px-3 py-2.5 text-xs text-status-rejected">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>ไม่สามารถโหลดประวัติการซิงก์ได้</span>
          </div>
        ) : history.length === 0 ? (
          <p className="py-2 text-xs text-muted-foreground">
            ยังไม่มีประวัติการซิงก์
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {history.map((item) => {
              const { tone, label } = getSyncStatusMeta(item.status);
              const isFailed =
                item.status.toLowerCase() === "error" ||
                item.status.toLowerCase() === "failed";
              const syncTime = formatThaiDateTime(
                item.finished_at || item.started_at,
              );
              const countText = (item.records_count ?? 0).toLocaleString("th-TH");

              return (
                <li key={item.id} className="py-2.5 first:pt-1 last:pb-0">
                  <Link
                    href="/sync"
                    className="-mx-1.5 block space-y-1 rounded-[var(--radius-panel)] px-1.5 py-1 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <StatusBadge tone={tone} size="xs" label={label} />
                        <span className="truncate text-muted-foreground">
                          {getSyncScopeLabel(item.scope)}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-foreground">
                        {countText} รายการ
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="tabular-nums">{syncTime}</span>
                      <span className="truncate">
                        {item.source === "auto" ? "อัตโนมัติ" : "สั่งเอง"}
                      </span>
                    </div>
                    {isFailed && item.message && (
                      <p className="line-clamp-2 text-[11px] text-status-rejected">
                        {item.message}
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

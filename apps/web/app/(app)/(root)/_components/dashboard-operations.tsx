import React from "react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { formatThaiTime } from "@/lib/date";
import { cn } from "@repo/ui/lib/utils";
import { getDashboardLatestSync } from "../services/dashboard-service";

function getSyncStatusMeta(status: string): {
  dotClass: string;
  label: string;
} {
  switch (status.toLowerCase()) {
    case "completed":
      return { dotClass: "bg-emerald-500", label: "สำเร็จ" };
    case "error":
    case "failed":
      return { dotClass: "bg-destructive", label: "ล้มเหลว" };
    default:
      return { dotClass: "bg-amber-500", label: "กำลังทำงาน" };
  }
}

export async function DashboardOperations() {
  const user = await getServerCurrentUser();
  if (!user) {
    return null;
  }

  const latestSync = await getDashboardLatestSync(user);
  if (!latestSync) {
    return null;
  }

  const { dotClass, label } = getSyncStatusMeta(latestSync.status);
  const syncTime = formatThaiTime(
    latestSync.finished_at || latestSync.started_at,
  );
  const countText = (latestSync.records_count ?? 0).toLocaleString();

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-6 py-4 text-xs">
      <span
        className={cn("size-2 shrink-0 rounded-full", dotClass)}
        aria-hidden="true"
      />
      <p className="truncate text-muted-foreground">
        ซิงก์ข้อมูลล่าสุด{" "}
        <span className="font-medium text-foreground tabular-nums">
          {syncTime}
        </span>{" "}
        · {label}{" "}
        <span className="font-medium text-foreground tabular-nums">
          {countText}
        </span>{" "}
        รายการ
      </p>
    </div>
  );
}

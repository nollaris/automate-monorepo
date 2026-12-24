import React from "react";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { AlertTriangle } from "lucide-react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { formatThaiDateTime } from "@/lib/date";
import { getDashboardSyncOverview } from "../_lib/dashboard-service";

export async function SyncAlertBanner() {
  const user = await getServerCurrentUser();
  if (!user || user.role !== "admin") {
    return null;
  }

  const overview = await getDashboardSyncOverview(user);
  if (!overview) {
    return null;
  }

  const workerDown = overview.queue !== null && !overview.queue.worker_alive;
  const latestHistory = overview.history[0] ?? null;
  const latestStatus = (latestHistory?.status || "").toLowerCase();
  const latestFailed =
    latestStatus === "error" || latestStatus === "failed";
  const currentJobFailed =
    (overview.queue?.current_job?.status || "").toLowerCase() === "error";

  if (!workerDown && !latestFailed && !currentJobFailed) {
    return null;
  }

  const title = workerDown
    ? "Background Worker หยุดทำงาน"
    : "การซิงก์ข้อมูลล่าสุดล้มเหลว";

  const detail = workerDown
    ? "ระบบไม่สามารถประมวลผลงานซิงก์อัตโนมัติได้ในขณะนี้ กรุณาตรวจสอบที่หน้าซิงก์ข้อมูล"
    : currentJobFailed
      ? overview.queue?.current_job?.error ||
        overview.queue?.current_job?.message ||
        "งานซิงก์ล่าสุดเกิดข้อผิดพลาด"
      : `${latestHistory?.finished_at || latestHistory?.started_at ? `เมื่อ ${formatThaiDateTime(latestHistory.finished_at || latestHistory.started_at)} — ` : ""}${latestHistory?.message || "กรุณาตรวจสอบรายละเอียดในหน้าซิงก์ข้อมูล"}`;

  return (
    <Alert variant="destructive">
      <AlertTriangle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 break-words">{detail}</p>
        <Link
          href="/sync"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "min-h-10 shrink-0 border-destructive/40 bg-background text-foreground hover:bg-muted",
          )}
        >
          ไปหน้าซิงก์ข้อมูล
        </Link>
      </AlertDescription>
    </Alert>
  );
}

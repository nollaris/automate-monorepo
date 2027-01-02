"use client";

import React from "react";
import type { AutoSyncSettings } from "@/lib/api/settings";
import type { SyncHistoryItem } from "@/lib/api/sync";
import { formatThaiDateTime } from "@/lib/date";
import { SummaryStrip } from "@/components/summary-strip";
import { Skeleton } from "@repo/ui/components/skeleton";
import { getStatusLabel } from "../_lib/sync-status";

interface SyncSummaryCardsProps {
  settings: AutoSyncSettings | null | undefined;
  settingsLoading: boolean;
  latestRun: SyncHistoryItem | null;
  historyLoading: boolean;
  isRunning: boolean;
}

function computeNextRunLabel(
  settings: AutoSyncSettings | null | undefined,
  hasCredentials: boolean,
): { value: string; subtitle?: string } {
  if (!settings) {
    return { value: "-", subtitle: "กำลังโหลดข้อมูล" };
  }
  if (!hasCredentials) {
    return { value: "ยังไม่พร้อม", subtitle: "กรุณาตั้งค่าบัญชีพอร์ทัล" };
  }
  if (!settings.enabled) {
    return { value: "ปิดใช้งาน", subtitle: "ทำงานเฉพาะเมื่อสั่งซิงก์เอง" };
  }
  if (!settings.last_run_at) {
    return {
      value: "รอเริ่มรอบแรก",
      subtitle: `ทุก ${settings.interval_minutes} นาที`,
    };
  }
  const lastDate = new Date(settings.last_run_at);
  if (Number.isNaN(lastDate.getTime())) {
    return { value: "-", subtitle: `ทุก ${settings.interval_minutes} นาที` };
  }
  const nextDate = new Date(
    lastDate.getTime() + settings.interval_minutes * 60_000,
  );
  return {
    value: formatThaiDateTime(nextDate.toISOString()),
    subtitle: "คำนวณจากรอบล่าสุด",
  };
}

export function SyncSummaryCards({
  settings,
  settingsLoading,
  latestRun,
  historyLoading,
  isRunning,
}: SyncSummaryCardsProps) {
  const hasCredentials =
    Boolean(settings?.portal_username?.trim()) &&
    Boolean(settings?.has_password);

  const isLoading = settingsLoading || historyLoading;

  if (isLoading) {
    return (
      <div
        className="flex items-stretch divide-x divide-border overflow-hidden border-y border-border bg-card"
        aria-busy="true"
        aria-label="กำลังโหลดสรุปสถานะการซิงก์"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex-1 space-y-2 px-4 py-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-5 w-28" />
          </div>
        ))}
      </div>
    );
  }

  const autoSyncValue = !hasCredentials
    ? "ยังไม่ตั้งค่าบัญชี"
    : settings?.enabled
      ? "เปิดใช้งาน"
      : "ปิดใช้งาน";
  const autoSyncSub = !hasCredentials
    ? "กดปุ่มตั้งค่าเพื่อระบุบัญชี"
    : settings?.enabled
      ? `ทุก ${settings.interval_minutes} นาที`
      : "สั่งซิงก์ด้วยตนเองได้ตลอดเวลา";

  const latestTimestamp =
    latestRun?.finished_at ||
    latestRun?.started_at ||
    settings?.last_run_at ||
    null;
  const latestRunValue = latestTimestamp
    ? formatThaiDateTime(latestTimestamp)
    : "ยังไม่เคยซิงก์";
  const latestRunSub = latestRun?.triggered_by?.trim()
    ? latestRun.triggered_by.trim().toLowerCase() === "auto-sync"
      ? "โดยระบบอัตโนมัติ"
      : `โดย ${latestRun.triggered_by}`
    : latestTimestamp
      ? "ตามเวลาไทย (UTC+7)"
      : "ยังไม่มีประวัติการทำงาน";

  const nextRun = computeNextRunLabel(settings, hasCredentials);

  const lastStatus = latestRun?.status?.toLowerCase() ?? "";
  const isLastFailed = lastStatus === "error" || lastStatus === "failed";
  const isLastDone = lastStatus === "completed";
  const lastResultValue = isRunning
    ? "กำลังซิงก์..."
    : latestRun
      ? getStatusLabel(latestRun.status)
      : "-";
  const lastResultSub = isRunning
    ? "กำลังประมวลผลรายการคำขอ"
    : latestRun
      ? isLastDone
        ? `ดึงข้อมูล ${(latestRun.records_count ?? 0).toLocaleString("th-TH")} รายการ`
        : isLastFailed
          ? latestRun.message || "เกิดข้อผิดพลาดในการซิงก์"
          : `${(latestRun.records_count ?? 0).toLocaleString("th-TH")} รายการ`
      : "ยังไม่มีผลลัพธ์";

  return (
    <div className="space-y-0">
      <SummaryStrip
        items={[
          {
            key: "auto-sync",
            label: "ซิงก์อัตโนมัติ",
            value: <span className="text-base">{autoSyncValue}</span>,
            tone: !hasCredentials
              ? "pending"
              : settings?.enabled
                ? "done"
                : "neutral",
          },
          {
            key: "latest-run",
            label: "ซิงก์ล่าสุด",
            value: (
              <span className="text-sm font-semibold tabular-nums md:text-base">
                {latestRunValue}
              </span>
            ),
            tone: "neutral",
          },
          {
            key: "next-run",
            label: "รอบถัดไป",
            value: (
              <span className="text-sm font-semibold tabular-nums md:text-base">
                {nextRun.value}
              </span>
            ),
            tone: "neutral",
          },
          {
            key: "last-result",
            label: "ผลล่าสุด",
            value: <span className="text-base">{lastResultValue}</span>,
            tone: isRunning
              ? "active"
              : isLastFailed
                ? "rejected"
                : isLastDone
                  ? "done"
                  : "neutral",
          },
        ]}
      />
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-border bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground lg:grid-cols-4">
        <span className="truncate">{autoSyncSub}</span>
        <span className="truncate">{latestRunSub}</span>
        <span className="truncate">{nextRun.subtitle || "-"}</span>
        <span className="truncate" title={latestRun?.message || undefined}>
          {lastResultSub}
        </span>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import type { AutoSyncSettings } from "@/lib/api/settings";
import type { SyncHistoryItem } from "@/lib/api/sync";
import { formatThaiDateTime } from "@/lib/date";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  RefreshCw,
  XCircle,
} from "lucide-react";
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
    return { value: "—", subtitle: "กำลังโหลดข้อมูล" };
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
    return { value: "—", subtitle: `ทุก ${settings.interval_minutes} นาที` };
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
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        aria-busy="true"
        aria-label="กำลังโหลดสรุปสถานะการซิงก์"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} size="sm">
            <CardHeader>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-1 h-6 w-32" />
              <Skeleton className="mt-1 h-3 w-28" />
            </CardHeader>
          </Card>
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
      : "—";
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
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card size="sm">
        <CardHeader>
          <CardDescription className="text-xs">ซิงก์อัตโนมัติ</CardDescription>
          <CardTitle className="text-base font-semibold">
            {autoSyncValue}
          </CardTitle>
          <p className="text-xs text-muted-foreground">{autoSyncSub}</p>
          <CardAction>
            <RefreshCw className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardDescription className="text-xs">ซิงก์ล่าสุด</CardDescription>
          <CardTitle className="font-mono text-base font-semibold tabular-nums">
            {latestRunValue}
          </CardTitle>
          <p className="truncate text-xs text-muted-foreground">
            {latestRunSub}
          </p>
          <CardAction>
            <Clock className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardDescription className="text-xs">รอบถัดไป</CardDescription>
          <CardTitle className="font-mono text-base font-semibold tabular-nums">
            {nextRun.value}
          </CardTitle>
          {nextRun.subtitle && (
            <p className="text-xs text-muted-foreground">{nextRun.subtitle}</p>
          )}
          <CardAction>
            <CalendarClock className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardDescription className="text-xs">ผลล่าสุด</CardDescription>
          <CardTitle
            className={
              isLastFailed && !isRunning
                ? "text-base font-semibold text-destructive"
                : "text-base font-semibold"
            }
          >
            {lastResultValue}
          </CardTitle>
          <p
            className="truncate text-xs text-muted-foreground"
            title={latestRun?.message || undefined}
          >
            {lastResultSub}
          </p>
          <CardAction>
            {isLastFailed && !isRunning ? (
              <XCircle className="size-4 text-destructive" />
            ) : (
              <CheckCircle2 className="size-4 text-muted-foreground" />
            )}
          </CardAction>
        </CardHeader>
      </Card>
    </div>
  );
}

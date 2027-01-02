"use client";

import React, { useMemo } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";
import { cn } from "@repo/ui/lib/utils";
import { formatThaiDateTime } from "@/lib/date";
import type { RequestAuditTrailItem } from "@/types/domain";
import {
  AlertCircle,
  ArrowRightCircle,
  CheckCircle2,
  CheckSquare,
  Clock,
  FilePlus,
  History,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type AuditOutcome =
  "approved" | "rejected" | "pending" | "submitted" | "neutral";

interface AuditTrailCardProps {
  auditTrails: RequestAuditTrailItem[];
  isLoading: boolean;
  embedded?: boolean;
  sortOrder?: "asc" | "desc";
  scrollable?: boolean;
}

const OUTCOME_STYLES: Record<
  AuditOutcome,
  {
    badge: string;
    iconBg: string;
    dot: string;
    pill: string;
  }
> = {
  submitted: {
    badge:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-400/30 dark:bg-blue-400/15 dark:text-blue-300",
    iconBg:
      "bg-blue-500/10 text-blue-600 dark:bg-blue-400/15 dark:text-blue-400",
    dot: "bg-blue-500",
    pill: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-400/30 dark:bg-blue-400/15 dark:text-blue-300",
  },
  pending: {
    badge:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
    iconBg:
      "bg-amber-500/10 text-amber-600 dark:bg-amber-400/15 dark:text-amber-400",
    dot: "bg-amber-500",
    pill: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
  },
  approved: {
    badge:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300",
    iconBg:
      "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-400",
    dot: "bg-emerald-500",
    pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300",
  },
  rejected: {
    badge:
      "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/15",
    iconBg: "bg-destructive/10 text-destructive dark:bg-destructive/15",
    dot: "bg-destructive",
    pill: "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/15",
  },
  neutral: {
    badge: "border-border bg-muted text-muted-foreground",
    iconBg: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
    pill: "border-border bg-muted text-muted-foreground",
  },
};

function classifyAuditOutcome(trail: RequestAuditTrailItem): AuditOutcome {
  const combined = `${trail.status || ""} ${trail.action || ""}`;
  if (/ไม่อนุมัติ|reject|cancel|ยกเลิก|denied|fail/i.test(combined)) {
    return "rejected";
  }
  if (/อนุมัติ|completed|done|approve|finish|close/i.test(combined)) {
    return "approved";
  }
  if (
    /รอ|pending|wait|review|ตรวจสอบ|forward|ส่งต่อ|ครบถ้วน|save|บันทึก/i.test(
      combined,
    )
  ) {
    return "pending";
  }
  if (/ส่ง|submit|create|สร้าง|open/i.test(combined)) {
    return "submitted";
  }
  return "neutral";
}

function getOutcomeIcon(outcome: AuditOutcome, isLatest: boolean) {
  switch (outcome) {
    case "submitted":
      return FilePlus;
    case "rejected":
      return XCircle;
    case "approved":
      return isLatest ? CheckCircle2 : ShieldCheck;
    case "pending":
      return CheckSquare;
    default:
      return Clock;
  }
}

function hasMeaningfulComment(comment?: string | null): boolean {
  if (!comment) return false;
  const trimmed = comment.trim();
  return trimmed.length > 0 && trimmed !== "-";
}

function getInitials(name?: string | null): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "ร";
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.slice(0, 1) ?? ""}${parts[1]?.slice(0, 1) ?? ""}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

function parseActionTimestamp(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(
    trimmed,
  )
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function formatLeadTime(
  currentAt?: string | null,
  previousAt?: string | null,
  isFirstChronological?: boolean,
): { text: string; isSlow: boolean } {
  if (isFirstChronological) {
    return { text: "เริ่มต้นเคส", isSlow: false };
  }
  const curMs = parseActionTimestamp(currentAt);
  const prevMs = parseActionTimestamp(previousAt);
  if (curMs === null || prevMs === null || curMs < prevMs) {
    return { text: "-", isSlow: false };
  }

  const diffSeconds = Math.floor((curMs - prevMs) / 1000);
  const isSlow = diffSeconds >= 24 * 3600;

  if (diffSeconds < 60) {
    return { text: `+${diffSeconds} วินาที`, isSlow: false };
  }
  const totalMinutes = Math.floor(diffSeconds / 60);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return {
      text: hours > 0 ? `+${days} วัน ${hours} ชม.` : `+${days} วัน`,
      isSlow,
    };
  }
  if (hours > 0) {
    return {
      text: minutes > 0 ? `+${hours} ชม. ${minutes} นาที` : `+${hours} ชม.`,
      isSlow,
    };
  }
  return { text: `+${minutes} นาที`, isSlow: false };
}

function getActorRole(rawData?: Record<string, unknown> | null): string | null {
  if (!rawData || typeof rawData !== "object") return null;
  const candidate =
    rawData.role ?? rawData.position ?? rawData.title ?? rawData.department;
  return typeof candidate === "string" && candidate.trim()
    ? candidate.trim()
    : null;
}

export function AuditTrailCard({
  auditTrails,
  isLoading,
  embedded = false,
  sortOrder = "desc",
  scrollable = true,
}: AuditTrailCardProps) {
  const chronologicalTrails = useMemo(
    () =>
      [...auditTrails].sort((a, b) => {
        const aTime = parseActionTimestamp(a.action_at);
        const bTime = parseActionTimestamp(b.action_at);
        if (aTime !== null && bTime !== null && aTime !== bTime) {
          return aTime - bTime;
        }
        if (aTime !== null && bTime === null) return -1;
        if (aTime === null && bTime !== null) return 1;
        return (b.seq ?? 0) - (a.seq ?? 0);
      }),
    [auditTrails],
  );

  const enrichedTrails = useMemo(() => {
    const latestIdx = chronologicalTrails.length - 1;
    const mapped = chronologicalTrails.map((trail, idx) => {
      const previous = idx > 0 ? chronologicalTrails[idx - 1] : undefined;
      const leadTime = formatLeadTime(
        trail.action_at,
        previous?.action_at,
        idx === 0,
      );
      return {
        trail,
        isLatest: idx === latestIdx,
        leadTime,
      };
    });
    if (sortOrder === "asc") {
      return mapped;
    }
    return mapped.sort((a, b) => {
      const aTime = parseActionTimestamp(a.trail.action_at);
      const bTime = parseActionTimestamp(b.trail.action_at);
      if (aTime !== null && bTime !== null && aTime !== bTime) {
        return bTime - aTime;
      }
      if (aTime !== null && bTime === null) return -1;
      if (aTime === null && bTime !== null) return 1;
      return (a.trail.seq ?? 0) - (b.trail.seq ?? 0);
    });
  }, [chronologicalTrails, sortOrder]);

  const latestSyncedAt = useMemo(() => {
    const synced = auditTrails
      .map((t) => t.synced_at)
      .filter((v): v is string => Boolean(v))
      .sort();
    return synced[synced.length - 1] ?? null;
  }, [auditTrails]);

  const latestTrail = chronologicalTrails[chronologicalTrails.length - 1];
  const latestOutcome = latestTrail
    ? classifyAuditOutcome(latestTrail)
    : "neutral";
  const latestStatusLabel = latestTrail
    ? latestTrail.status || latestTrail.action || null
    : null;

  const latestStatusPill = latestStatusLabel && (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        OUTCOME_STYLES[latestOutcome].pill,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          OUTCOME_STYLES[latestOutcome].dot,
          latestOutcome === "pending" && "animate-pulse",
        )}
        aria-hidden="true"
      />
      <span>{latestStatusLabel}</span>
    </span>
  );

  const syncSummary = (
    <>
      <RefreshCw className="size-3 shrink-0" />
      <span>
        {latestSyncedAt ? (
          <>
            ซิงก์ข้อมูลล่าสุดเมื่อ{" "}
            <span className="font-mono font-medium text-foreground">
              {formatThaiDateTime(latestSyncedAt)}
            </span>
          </>
        ) : (
          "ข้อมูลประวัติการอนุมัติและสถานะจากระบบต้นทาง"
        )}
      </span>
    </>
  );

  const bodyContent = isLoading ? (
    <div
      aria-busy="true"
      aria-label="กำลังโหลดประวัติการอนุมัติ"
      className="space-y-4"
    >
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex gap-4">
          <Skeleton className="hidden size-10 shrink-0 rounded-full sm:block" />
          <div className="flex-1 space-y-2.5 rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  ) : enrichedTrails.length === 0 ? (
    <Empty className="py-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <History />
        </EmptyMedia>
        <EmptyTitle>ไม่มีประวัติการอนุมัติ</EmptyTitle>
        <EmptyDescription>
          ยังไม่มีข้อมูลประวัติการอนุมัติจากระบบต้นทางสำหรับคำขอนี้
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : (
    <div
      role={scrollable ? "region" : undefined}
      aria-label={scrollable ? "รายการประวัติสถานะ" : undefined}
      tabIndex={scrollable ? 0 : undefined}
      className={
        scrollable
          ? "max-h-96 overflow-y-auto overscroll-contain rounded-lg pr-1.5 pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:pr-2"
          : undefined
      }
    >
      <ol className="relative space-y-4">
        <div
          aria-hidden="true"
          className="hidden sm:block absolute left-[19px] top-6 bottom-6 w-0.5 bg-border"
        />
        {enrichedTrails.map(({ trail, isLatest, leadTime }, idx) => {
          const outcome = classifyAuditOutcome(trail);
          const styles = OUTCOME_STYLES[outcome];
          const OutcomeIcon = getOutcomeIcon(outcome, isLatest);
          const stepTitle = trail.status || trail.action || "อัปเดตแล้ว";
          const actionLabel = trail.action || trail.status || "อัปเดตแล้ว";
          const actorRole = getActorRole(trail.raw_data);
          const showComment = hasMeaningfulComment(trail.comment);

          return (
            <li
              key={trail.id ?? `${trail.seq}-${idx}`}
              className="group relative flex flex-col gap-3 sm:flex-row sm:gap-5"
            >
              <div className="hidden sm:flex shrink-0 flex-col items-center z-10 mt-1">
                <div
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full border-2 border-background shadow-xs ring-1 ring-border transition-transform group-hover:scale-105",
                    styles.iconBg,
                  )}
                >
                  <OutcomeIcon className="size-4" />
                </div>
              </div>

              <div
                className={cn(
                  "flex-1 rounded-xl border bg-card p-4 transition-colors",
                  isLatest
                    ? "border-primary/40 shadow-xs ring-1 ring-primary/10"
                    : "border-border hover:border-border/80",
                )}
              >
                <div className="mb-3 flex flex-col justify-between gap-2 md:flex-row md:items-start">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold",
                        styles.badge,
                      )}
                    >
                      {actionLabel}
                    </span>
                    <h3 className="text-sm font-semibold text-foreground">
                      {stepTitle}
                    </h3>
                    {isLatest && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                        ล่าสุด
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {leadTime.text !== "-" && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
                          leadTime.isSlow
                            ? "border border-destructive/30 bg-destructive/10 text-destructive"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {leadTime.isSlow ? (
                          <AlertCircle className="size-3" />
                        ) : (
                          <Clock className="size-3" />
                        )}
                        <span>{leadTime.text}</span>
                      </span>
                    )}
                    <time
                      dateTime={trail.action_at || undefined}
                      className="font-mono text-xs text-muted-foreground tabular-nums"
                    >
                      {formatThaiDateTime(trail.action_at, {
                        includeSeconds: true,
                      })}
                    </time>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/50 p-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-foreground">
                    {getInitials(trail.action_by)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {trail.action_by || "ระบบ"}
                    </p>
                    {actorRole && (
                      <p
                        className="truncate text-xs text-muted-foreground"
                        title={actorRole}
                      >
                        {actorRole}
                      </p>
                    )}
                  </div>
                </div>

                {showComment && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2 text-xs text-foreground">
                    <ArrowRightCircle className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <span className="mr-1 font-medium text-primary/80">
                        สถานะถัดไป / หมายเหตุ:
                      </span>
                      <span className="whitespace-pre-wrap font-medium text-foreground">
                        {trail.comment.trim()}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <p className="pt-3 text-center text-xs text-muted-foreground">
        * ระยะเวลาที่ใช้คำนวณอัตโนมัติจากส่วนต่างของเวลาในแต่ละขั้นตอน
        เพื่อช่วยวิเคราะห์ขั้นตอนที่ล่าช้า
      </p>
    </div>
  );

  if (embedded) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">{syncSummary}</div>
          {latestStatusPill}
        </div>
        {bodyContent}
      </div>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-2.5 text-primary shrink-0">
            <History className="size-4" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-sm font-semibold">
                ประวัติการดำเนินการ
              </CardTitle>
              {latestStatusPill}
            </div>
            <CardDescription className="flex items-center gap-1.5 text-xs">
              {syncSummary}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">{bodyContent}</CardContent>
    </Card>
  );
}

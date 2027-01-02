import React from "react";
import { cn } from "@repo/ui/lib/utils";
import {
  LOG_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
} from "@/lib/display-labels";

export type StatusTone =
  | "pending"
  | "active"
  | "done"
  | "rejected"
  | "urgent"
  | "neutral";

const TONE_BADGE_CLASS: Record<StatusTone, string> = {
  pending:
    "border-status-pending-border bg-status-pending-soft text-status-pending",
  active:
    "border-status-active-border bg-status-active-soft text-status-active",
  done: "border-status-done-border bg-status-done-soft text-status-done",
  rejected:
    "border-status-rejected-border bg-status-rejected-soft text-status-rejected",
  urgent:
    "border-status-urgent-border bg-status-urgent-soft text-status-urgent",
  neutral:
    "border-status-neutral-border bg-status-neutral-soft text-status-neutral",
};

const TONE_DOT_CLASS: Record<StatusTone, string> = {
  pending: "bg-status-pending",
  active: "bg-status-active",
  done: "bg-status-done",
  rejected: "bg-status-rejected",
  urgent: "bg-status-urgent",
  neutral: "bg-status-neutral",
};

const EXTRA_STATUS_LABELS: Record<string, string> = {
  queued: "รอคิว",
  running: "กำลังทำงาน",
  syncing: "กำลังซิงก์",
  partial: "สำเร็จบางส่วน",
  active: "ใช้งานอยู่",
  inactive: "ปิดใช้งาน",
  enabled: "เปิดใช้งาน",
  disabled: "ปิดใช้งาน",
  urgent: "เร่งด่วน",
  matched: "จับคู่แล้ว",
  unmatched: "ยังไม่จับคู่",
  created: "สร้างแล้ว",
};

export function resolveStatusTone(status?: string | null): StatusTone {
  const key = status?.trim().toLowerCase();
  if (!key) return "neutral";

  switch (key) {
    case "pending":
    case "queued":
    case "waiting":
    case "partial":
    case "warning":
    case "unmatched":
      return "pending";
    case "in_progress":
    case "running":
    case "syncing":
    case "processing":
    case "active":
    case "enabled":
      return "active";
    case "completed":
    case "done":
    case "success":
    case "succeeded":
    case "matched":
    case "created":
    case "ok":
      return "done";
    case "cancelled":
    case "canceled":
    case "rejected":
    case "failed":
    case "error":
    case "aborted":
      return "rejected";
    case "urgent":
    case "high":
    case "critical":
      return "urgent";
    case "inactive":
    case "disabled":
    case "neutral":
    default:
      return "neutral";
  }
}

export function resolveStatusLabel(status?: string | null): string {
  if (!status) return "-";
  const key = status.trim().toLowerCase();
  return (
    REQUEST_STATUS_LABELS[key] ??
    LOG_STATUS_LABELS[key] ??
    EXTRA_STATUS_LABELS[key] ??
    status
  );
}

export interface StatusBadgeProps {
  status?: string | null;
  tone?: StatusTone;
  label?: React.ReactNode;
  size?: "xs" | "sm";
  className?: string;
}

/**
 * Unified ledger status indicator pairing a semantic status dot with a text label.
 */
export function StatusBadge({
  status,
  tone,
  label,
  size = "sm",
  className,
}: StatusBadgeProps) {
  const resolvedTone = tone ?? resolveStatusTone(status);
  const resolvedLabel = label ?? resolveStatusLabel(status);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium leading-none",
        size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        TONE_BADGE_CLASS[resolvedTone],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT_CLASS[resolvedTone])}
      />
      <span>{resolvedLabel}</span>
    </span>
  );
}


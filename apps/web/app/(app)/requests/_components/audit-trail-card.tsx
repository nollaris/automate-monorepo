"use client";

import React, { useMemo, useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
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
import { formatThaiDateTime } from "@/lib/date";
import type { RequestAuditTrailItem } from "@/types";
import {
  ArrowDownUp,
  CheckCircle2,
  CircleDot,
  Clock,
  History,
  MessageSquareText,
  Send,
  XCircle,
} from "lucide-react";

type AuditOutcome = "approved" | "rejected" | "pending" | "submitted" | "neutral";

interface AuditTrailCardProps {
  auditTrails: RequestAuditTrailItem[];
  isLoading: boolean;
}

function classifyAuditOutcome(trail: RequestAuditTrailItem): AuditOutcome {
  const combined = `${trail.status || ""} ${trail.action || ""}`;
  if (/ไม่อนุมัติ|reject|cancel|ยกเลิก|denied|fail/i.test(combined)) {
    return "rejected";
  }
  if (/อนุมัติ|completed|done|approve|finish|close/i.test(combined)) {
    return "approved";
  }
  if (/รอ|pending|wait|review|ตรวจสอบ|forward|ส่งต่อ/i.test(combined)) {
    return "pending";
  }
  if (/ส่ง|submit|create|สร้าง|open|save|บันทึก/i.test(combined)) {
    return "submitted";
  }
  return "neutral";
}

function hasMeaningfulComment(comment?: string | null): boolean {
  if (!comment) return false;
  const trimmed = comment.trim();
  return trimmed.length > 0 && trimmed !== "-";
}

function getActorInitials(actor?: string | null): string {
  const cleaned = (actor || "").trim();
  if (!cleaned || cleaned === "-") return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] || ""}${parts[1]![0] || ""}`.toUpperCase();
}

const OUTCOME_STYLES: Record<
  AuditOutcome,
  {
    nodeClass: string;
    badgeClass: string;
    commentBorderClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  approved: {
    nodeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    commentBorderClass: "border-l-emerald-500/60",
    Icon: CheckCircle2,
  },
  rejected: {
    nodeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    badgeClass: "border-destructive/30 bg-destructive/10 text-destructive",
    commentBorderClass: "border-l-destructive",
    Icon: XCircle,
  },
  pending: {
    nodeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    commentBorderClass: "border-l-amber-500/60",
    Icon: Clock,
  },
  submitted: {
    nodeClass: "border-primary/30 bg-primary/10 text-primary",
    badgeClass: "border-primary/30 bg-primary/10 text-primary",
    commentBorderClass: "border-l-primary/60",
    Icon: Send,
  },
  neutral: {
    nodeClass: "border-border bg-muted text-muted-foreground",
    badgeClass: "border-border bg-muted/50 text-muted-foreground",
    commentBorderClass: "border-l-border",
    Icon: CircleDot,
  },
};

export function AuditTrailCard({
  auditTrails,
  isLoading,
}: AuditTrailCardProps) {
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [commentsOnly, setCommentsOnly] = useState(false);

  const sortedTrails = useMemo(() => {
    const copy = [...auditTrails].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
    return sortOrder === "newest" ? copy.reverse() : copy;
  }, [auditTrails, sortOrder]);

  const commentCount = useMemo(
    () => auditTrails.filter((t) => hasMeaningfulComment(t.comment)).length,
    [auditTrails],
  );

  const visibleTrails = useMemo(() => {
    if (!commentsOnly) return sortedTrails;
    return sortedTrails.filter((t) => hasMeaningfulComment(t.comment));
  }, [sortedTrails, commentsOnly]);

  const latestSyncedAt = useMemo(() => {
    const syncedValues = auditTrails
      .map((t) => t.synced_at)
      .filter((v): v is string => Boolean(v));
    if (syncedValues.length === 0) return null;
    syncedValues.sort();
    return syncedValues[syncedValues.length - 1] ?? null;
  }, [auditTrails]);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <History className="size-4 text-muted-foreground" />
          <span>Automate Audit Trails</span>
        </CardTitle>
        <CardDescription>
          {latestSyncedAt
            ? `Last synced from Automate at ${formatThaiDateTime(latestSyncedAt)}`
            : "Chronological approval and workflow events synced from Automate"}
        </CardDescription>
        <CardAction className="flex flex-wrap items-center gap-1.5">
          {auditTrails.length > 0 && commentCount > 0 && (
            <Button
              type="button"
              size="xs"
              variant={commentsOnly ? "secondary" : "outline"}
              onClick={() => setCommentsOnly((prev) => !prev)}
            >
              <MessageSquareText data-icon="inline-start" />
              <span>With notes ({commentCount})</span>
            </Button>
          )}
          {auditTrails.length > 1 && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() =>
                setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))
              }
            >
              <ArrowDownUp data-icon="inline-start" />
              <span>{sortOrder === "newest" ? "Newest first" : "Oldest first"}</span>
            </Button>
          )}
          <Badge variant="secondary" className="font-mono tabular-nums">
            {auditTrails.length}{" "}
            {auditTrails.length === 1 ? "entry" : "entries"}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div
            aria-busy="true"
            aria-label="Loading audit trails"
            className="space-y-4"
          >
            {[0, 1, 2].map((item) => (
              <div key={item} className="flex items-start gap-3">
                <Skeleton className="size-7 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3.5 w-32" />
                  </div>
                  <Skeleton className="h-3.5 w-36" />
                </div>
              </div>
            ))}
          </div>
        ) : auditTrails.length === 0 ? (
          <Empty className="py-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <History />
              </EmptyMedia>
              <EmptyTitle>No audit trails</EmptyTitle>
              <EmptyDescription>
                No audit trails synced from Automate for this request.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : visibleTrails.length === 0 ? (
          <Empty className="py-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MessageSquareText />
              </EmptyMedia>
              <EmptyTitle>No entries with notes</EmptyTitle>
              <EmptyDescription>
                None of the {auditTrails.length} audit trail entries include a
                comment.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className="relative space-y-0">
            {visibleTrails.map((trail, idx) => {
              const outcome = classifyAuditOutcome(trail);
              const { nodeClass, badgeClass, commentBorderClass, Icon } =
                OUTCOME_STYLES[outcome];
              const isLast = idx === visibleTrails.length - 1;
              const showStatusBadge =
                Boolean(trail.status) && trail.status !== trail.action;
              const showComment = hasMeaningfulComment(trail.comment);
              const formattedTime = formatThaiDateTime(trail.action_at, {
                includeSeconds: true,
              });

              return (
                <li
                  key={trail.id ?? `${trail.seq}-${idx}`}
                  className="relative flex gap-3.5 pb-5 last:pb-0"
                >
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute top-7 bottom-0 left-3.5 w-px -translate-x-1/2 bg-border"
                    />
                  )}

                  <span
                    aria-hidden="true"
                    className={`relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border ${nodeClass}`}
                  >
                    <Icon className="size-3.5" />
                  </span>

                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {Number.isFinite(trail.seq) && (
                          <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                            #{String(trail.seq).padStart(2, "0")}
                          </span>
                        )}
                        <span className="text-sm font-medium text-foreground">
                          {trail.action || trail.status || "Updated"}
                        </span>
                        {showStatusBadge && (
                          <Badge
                            variant="outline"
                            className={`font-medium ${badgeClass}`}
                          >
                            {trail.status}
                          </Badge>
                        )}
                      </div>

                      <time
                        dateTime={trail.action_at || undefined}
                        className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground"
                      >
                        {formattedTime}
                      </time>
                    </div>

                    <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        aria-hidden="true"
                        className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-foreground"
                      >
                        {getActorInitials(trail.action_by)}
                      </span>
                      <span className="truncate font-medium text-foreground/90">
                        {trail.action_by || "System"}
                      </span>
                    </div>

                    {showComment && (
                      <div
                        className={`mt-2 max-w-[70ch] rounded-md border border-l-2 bg-muted/35 px-3 py-2 text-xs leading-relaxed text-foreground/90 ${commentBorderClass}`}
                      >
                        {trail.comment}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

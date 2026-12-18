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
import type { RequestAuditTrailItem } from "@/types/domain";
import { ArrowDownUp, History, MessageSquareText } from "lucide-react";

type AuditOutcome =
  "approved" | "rejected" | "pending" | "submitted" | "neutral";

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

// The dot is the only place outcome color is used; everything else stays neutral.
const DOT_CLASS: Record<AuditOutcome, string> = {
  approved: "bg-emerald-500",
  rejected: "bg-destructive",
  pending: "bg-amber-500",
  submitted: "bg-primary",
  neutral: "bg-muted-foreground",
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

  const visibleTrails = useMemo(
    () =>
      commentsOnly
        ? sortedTrails.filter((t) => hasMeaningfulComment(t.comment))
        : sortedTrails,
    [sortedTrails, commentsOnly],
  );

  const latestSyncedAt = useMemo(() => {
    const synced = auditTrails
      .map((t) => t.synced_at)
      .filter((v): v is string => Boolean(v))
      .sort();
    return synced[synced.length - 1] ?? null;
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
            : "Approval and workflow events synced from Automate"}
        </CardDescription>
        <CardAction className="flex flex-wrap items-center gap-1.5">
          {commentCount > 0 && (
            <Button
              type="button"
              size="xs"
              variant={commentsOnly ? "secondary" : "outline"}
              aria-pressed={commentsOnly}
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
                setSortOrder((prev) =>
                  prev === "newest" ? "oldest" : "newest",
                )
              }
            >
              <ArrowDownUp data-icon="inline-start" />
              <span>
                {sortOrder === "newest" ? "Newest first" : "Oldest first"}
              </span>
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
              <div key={item} className="space-y-1.5 border-l pl-4">
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-3.5 w-32" />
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
                None of the {auditTrails.length} entries include a comment.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className="space-y-3">
            {visibleTrails.map((trail, idx) => {
              const outcome = classifyAuditOutcome(trail);
              const showStatus =
                Boolean(trail.status) && trail.status !== trail.action;
              const showComment = hasMeaningfulComment(trail.comment);

              return (
                <li
                  key={trail.id ?? `${trail.seq}-${idx}`}
                  className="relative border-l pl-4 text-xs"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-1.5 left-0 -translate-x-1/2 size-2 rounded-full ${DOT_CLASS[outcome]}`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">
                        {showStatus
                          ? `${trail.action} · ${trail.status}`
                          : trail.action || trail.status || "Updated"}
                      </span>
                      <span className="text-muted-foreground">
                        by{" "}
                        <span className="font-medium text-foreground">
                          {trail.action_by || "System"}
                        </span>
                      </span>
                    </div>
                    <time
                      dateTime={trail.action_at || undefined}
                      className="font-mono text-xs text-muted-foreground"
                    >
                      {formatThaiDateTime(trail.action_at, {
                        includeSeconds: true,
                      })}
                    </time>
                  </div>
                  {showComment && (
                    <p className="mt-1 max-w-prose whitespace-pre-wrap rounded-md border bg-muted/30 px-2.5 py-1 text-muted-foreground">
                      {trail.comment.trim()}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

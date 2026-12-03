"use client";

import React from "react";
import type { SyncJob } from "@/lib/api";
import { cn } from "@repo/ui/lib/utils";
import { Card, CardContent } from "@repo/ui/components/card";
import { Check, Loader2, XCircle } from "lucide-react";

export const SYNC_STAGES = [
  { key: "connecting", label: "Connecting to portal" },
  { key: "authenticating", label: "Authenticating" },
  { key: "fetching", label: "Fetching access requests" },
  { key: "processing", label: "Processing requests" },
  { key: "completed", label: "Synchronization completed" },
] as const;

export type SyncStageKey = (typeof SYNC_STAGES)[number]["key"];

export interface ResolvedSyncStage {
  activeIndex: number;
  activeLabel: string;
  isCompleted: boolean;
  isFailed: boolean;
  isCancelled: boolean;
}

export function resolveSyncStage(
  job: SyncJob | null,
  isSubmitting: boolean,
): ResolvedSyncStage | null {
  if (
    isSubmitting &&
    (!job || (job.status !== "running" && job.status !== "queued"))
  ) {
    return {
      activeIndex: 0,
      activeLabel: SYNC_STAGES[0].label,
      isCompleted: false,
      isFailed: false,
      isCancelled: false,
    };
  }

  if (!job) return null;

  if (job.status === "queued") {
    return {
      activeIndex: 0,
      activeLabel: job.queue_position
        ? `Queued (position ${job.queue_position}), waiting for worker`
        : "Queued, waiting for worker",
      isCompleted: false,
      isFailed: false,
      isCancelled: false,
    };
  }

  if (job.status === "completed") {
    return {
      activeIndex: 4,
      activeLabel: SYNC_STAGES[4].label,
      isCompleted: true,
      isFailed: false,
      isCancelled: false,
    };
  }

  const haystack = `${job.step || ""} ${job.message || ""}`.toLowerCase();
  const progress = job.progress ?? 0;

  let index = 0;
  if (
    haystack.includes("process") ||
    haystack.includes("saving") ||
    haystack.includes("import") ||
    progress >= 70
  ) {
    index = 3;
  } else if (
    haystack.includes("fetch") ||
    haystack.includes("crawl") ||
    haystack.includes("scrap") ||
    progress >= 40
  ) {
    index = 2;
  } else if (
    haystack.includes("auth") ||
    haystack.includes("login") ||
    haystack.includes("sign") ||
    progress >= 20
  ) {
    index = 1;
  } else {
    index = 0;
  }

  return {
    activeIndex: index,
    activeLabel: SYNC_STAGES[index].label,
    isCompleted: false,
    isFailed: job.status === "error",
    isCancelled: job.status === "cancelled",
  };
}

export function sanitizeSyncLogLine(
  line: string,
  secretValue?: string,
): string {
  let sanitized = line;
  if (secretValue && secretValue.length >= 2) {
    sanitized = sanitized.split(secretValue).join("********");
  }
  sanitized = sanitized.replace(
    /((?:password|passwd|pwd|secret|token|authorization)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
    "$1********",
  );
  return sanitized;
}

export function isAuthErrorMessage(message?: string | null): boolean {
  if (!message) return false;
  return /(auth|login|credential|password|username|unauthorized|forbidden|invalid user|401|403)/i.test(
    message,
  );
}

interface SyncStageStepperProps {
  stage: ResolvedSyncStage;
}

export function SyncStageStepper({ stage }: SyncStageStepperProps) {
  return (
    <nav aria-label="Synchronization progress">
      <Card size="sm">
        <CardContent>
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {SYNC_STAGES.map((item, idx) => {
              const isDone =
                stage.isCompleted ||
                (!stage.isFailed && idx < stage.activeIndex);
              const isCurrent = !stage.isCompleted && idx === stage.activeIndex;
              const isCurrentFailed = isCurrent && stage.isFailed;
              const isCurrentCancelled = isCurrent && stage.isCancelled;

              return (
                <li
                  key={item.key}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs",
                    isCurrent &&
                      !isCurrentFailed &&
                      !isCurrentCancelled &&
                      "bg-muted font-medium text-foreground",
                    isCurrentFailed &&
                      "bg-destructive/10 font-medium text-destructive",
                    isCurrentCancelled &&
                      "bg-muted font-medium text-muted-foreground",
                    isDone && "font-medium text-foreground",
                    !isDone && !isCurrent && "text-muted-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] tabular-nums",
                      isDone &&
                        "border-primary bg-primary text-primary-foreground",
                      isCurrent &&
                        !isCurrentFailed &&
                        !isCurrentCancelled &&
                        "border-primary bg-primary text-primary-foreground",
                      isCurrentFailed &&
                        "border-destructive bg-destructive text-destructive-foreground",
                      isCurrentCancelled &&
                        "border-border bg-muted text-foreground",
                      !isDone && !isCurrent && "border-border bg-background",
                    )}
                  >
                    {isDone ? (
                      <Check className="size-3" />
                    ) : isCurrentFailed ? (
                      <XCircle className="size-3" />
                    ) : isCurrent && !isCurrentCancelled ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span className="truncate">{item.label}</span>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>
    </nav>
  );
}

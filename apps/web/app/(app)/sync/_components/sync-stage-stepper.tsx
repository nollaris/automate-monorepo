import React from "react";
import type { SyncJob } from "@/lib/api/sync";
import { cn } from "@repo/ui/lib/utils";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@repo/ui/components/progress";
import { Check, Loader2, XCircle } from "lucide-react";

export const SYNC_STAGES = [
  { key: "connecting", label: "กำลังเชื่อมต่อพอร์ทัล" },
  { key: "authenticating", label: "กำลังเข้าสู่ระบบ" },
  { key: "fetching", label: "กำลังดึงรายการคำขอ" },
  { key: "processing", label: "กำลังประมวลผลข้อมูล" },
  { key: "completed", label: "ซิงก์ข้อมูลเสร็จสิ้น" },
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
        ? `อยู่ในคิว (ลำดับที่ ${job.queue_position}) รอเริ่มทำงาน`
        : "อยู่ในคิว รอเริ่มทำงาน",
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

export function isAuthErrorMessage(message?: string | null): boolean {
  if (!message) return false;
  return /(auth|login|credential|password|username|unauthorized|forbidden|invalid user|401|403)/i.test(
    message,
  );
}

interface SyncStageStepperProps {
  stage: ResolvedSyncStage;
  progress?: number;
  message?: string;
}

export function SyncStageStepper({
  stage,
  progress,
  message,
}: SyncStageStepperProps) {
  const clampedProgress =
    typeof progress === "number"
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : stage.isCompleted
        ? 100
        : undefined;

  return (
    <nav aria-label="ความคืบหน้าการซิงก์ข้อมูล">
      <Card size="sm">
        <CardContent className="space-y-3">
          {clampedProgress !== undefined && (
            <Progress value={clampedProgress} className="gap-1.5">
              <ProgressLabel className="text-xs font-medium text-foreground">
                {message || stage.activeLabel}
              </ProgressLabel>
              <ProgressValue className="font-mono text-xs tabular-nums" />
            </Progress>
          )}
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
                      "flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-xs tabular-nums",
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

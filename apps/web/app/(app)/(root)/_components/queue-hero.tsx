"use client";

import React from "react";
import Link from "next/link";
import type { KpiStats } from "@/types";
import { cn } from "@repo/ui/lib/utils";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { ArrowUpRight, CheckCircle2, Clock, Layers } from "lucide-react";

interface QueueHeroProps {
  stats: KpiStats;
  hospitalLabel?: string;
}

export function QueueHero({ stats, hospitalLabel }: QueueHeroProps) {
  const completionPct =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  const pendingPct = stats.total > 0 ? 100 - completionPct : 0;
  const isClear = stats.pending === 0;

  return (
    <section
      aria-label="Queue balance summary"
      className="flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "inline-block size-2 rounded-full",
                  isClear
                    ? "bg-emerald-500"
                    : "bg-amber-500 animate-pulse motion-reduce:animate-none",
                )}
                aria-hidden="true"
              />
              <span className="text-sm font-medium text-muted-foreground">
                {isClear ? "Queue clear" : "Needs provisioning"}
              </span>
            </div>
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-foreground">
                {stats.pending.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">
                {stats.pending === 1 ? "request waiting" : "requests waiting"}
              </span>
            </div>
          </div>

          <Badge
            variant="outline"
            className={cn(
              "font-mono tabular-nums",
              completionPct >= 80
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
            )}
          >
            {completionPct}% resolved
          </Badge>
        </div>

        {/* Segmented completion ratio bar */}
        <div className="space-y-2">
          <div
            role="img"
            aria-label={`Completion ratio: ${stats.completed} provisioned (${completionPct}%), ${stats.pending} pending (${pendingPct}%)`}
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
          >
            {stats.completed > 0 && (
              <div
                className="h-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                style={{ width: `${completionPct}%` }}
              />
            )}
            {stats.pending > 0 && (
              <div
                className="h-full bg-amber-500/85 transition-all duration-300 dark:bg-amber-400/85"
                style={{ width: `${pendingPct}%` }}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2 rounded-xs bg-emerald-600 dark:bg-emerald-500"
                aria-hidden="true"
              />
              <span>Provisioned</span>
              <span className="font-mono font-medium tabular-nums text-foreground">
                {stats.completed.toLocaleString()}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2 rounded-xs bg-amber-500 dark:bg-amber-400"
                aria-hidden="true"
              />
              <span>Pending</span>
              <span className="font-mono font-medium tabular-nums text-foreground">
                {stats.pending.toLocaleString()}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Bottom KPI strip & direct action */}
      <div className="mt-5 space-y-3 border-t border-border pt-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Layers className="size-3.5 shrink-0" />
              <span>Total intake</span>
            </div>
            <p className="font-mono text-lg font-semibold tabular-nums">
              {stats.total.toLocaleString()}
            </p>
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Completed</span>
            </div>
            <p className="font-mono text-lg font-semibold tabular-nums">
              {stats.completed.toLocaleString()}
            </p>
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Pending</span>
            </div>
            <p className="font-mono text-lg font-semibold tabular-nums">
              {stats.pending.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs text-muted-foreground">
            {hospitalLabel
              ? `Scope: ${hospitalLabel}`
              : "All assigned hospitals"}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="xs"
              nativeButton={false}
              render={<Link href="/history" />}
            >
              <span>History</span>
            </Button>
            <Button
              variant="default"
              size="xs"
              nativeButton={false}
              render={<Link href="/requests" />}
            >
              <span>Open queue</span>
              <ArrowUpRight data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

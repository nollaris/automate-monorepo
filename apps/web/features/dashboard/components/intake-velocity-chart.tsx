"use client";

import React, { useMemo, useState } from "react";
import type { DailyIntakeBucket } from "@/lib/api/requests";
import type { RequestRecord } from "@/types/domain";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { BarChart3 } from "lucide-react";

interface IntakeVelocityChartProps {
  dailyIntake?: DailyIntakeBucket[];
  records: RequestRecord[];
}

interface DayBucket {
  dateKey: string;
  label: string;
  completed: number;
  pending: number;
  total: number;
}

function formatDateKeyLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
}

function toDayKey(isoString?: string): { key: string; label: string } | null {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const label = date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
  return { key: `${year}-${month}-${day}`, label };
}

export function IntakeVelocityChart({
  dailyIntake,
  records,
}: IntakeVelocityChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const buckets = useMemo<DayBucket[]>(() => {
    if (dailyIntake && dailyIntake.length > 0) {
      return dailyIntake.map((bucket) => ({
        dateKey: bucket.date_key,
        label: formatDateKeyLabel(bucket.date_key),
        completed: bucket.completed,
        pending: bucket.pending,
        total: bucket.total,
      }));
    }

    const map = new Map<string, DayBucket>();
    for (const r of records) {
      const info = toDayKey(r.created_at);
      if (!info) continue;
      const existing = map.get(info.key) ?? {
        dateKey: info.key,
        label: info.label,
        completed: 0,
        pending: 0,
        total: 0,
      };
      if (r.status === "completed") existing.completed += 1;
      else existing.pending += 1;
      existing.total += 1;
      map.set(info.key, existing);
    }

    return Array.from(map.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-7);
  }, [dailyIntake, records]);

  const windowTotal = useMemo(
    () => buckets.reduce((acc, b) => acc + b.total, 0),
    [buckets],
  );

  const maxVal = useMemo(() => {
    const m = Math.max(...buckets.map((b) => b.total), 1);
    return Math.ceil(m / 2) * 2 || 2;
  }, [buckets]);

  const activeBucket =
    hoveredIdx !== null && buckets[hoveredIdx] ? buckets[hoveredIdx] : null;

  const width = 560;
  const height = 188;
  const pad = { top: 18, right: 12, bottom: 26, left: 32 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  return (
    <section
      aria-label="Daily request intake velocity"
      className="flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Intake &amp; provisioning pace
          </h2>
          <p className="text-xs text-muted-foreground">
            Last {buckets.length || 7} active days of incoming requests
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          {activeBucket ? (
            <div className="flex items-center gap-2.5 rounded-md border border-border bg-muted/50 px-2.5 py-1">
              <span className="font-medium text-foreground">
                {activeBucket.label}
              </span>
              <span className="text-emerald-600 dark:text-emerald-400">
                {activeBucket.completed} done
              </span>
              <span className="text-amber-600 dark:text-amber-400">
                {activeBucket.pending} pending
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground">
              {windowTotal.toLocaleString()} in window
            </span>
          )}
        </div>
      </div>

      {buckets.length === 0 ? (
        <Empty className="my-4 border py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BarChart3 />
            </EmptyMedia>
            <EmptyTitle>No dated intake yet</EmptyTitle>
            <EmptyDescription>
              Daily intake will appear once requests with timestamps are logged.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="mt-3 flex-1">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="Stacked bar chart of completed and pending requests by day"
            className="h-48 w-full select-none overflow-visible"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {/* Horizontal grid lines */}
            {yTicks.map((tick) => {
              const y = pad.top + plotH - (tick / maxVal) * plotH;
              return (
                <g key={tick}>
                  <line
                    x1={pad.left}
                    x2={width - pad.right}
                    y1={y}
                    y2={y}
                    className="stroke-border"
                    strokeDasharray={tick === 0 ? undefined : "3 3"}
                    strokeWidth={1}
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-muted-foreground font-mono text-[10px] tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Daily stacked bars */}
            {buckets.map((bucket, idx) => {
              const slotW = plotW / buckets.length;
              const barW = Math.min(34, Math.max(14, slotW * 0.48));
              const x = pad.left + idx * slotW + (slotW - barW) / 2;
              const baseBottom = pad.top + plotH;

              const completedH = (bucket.completed / maxVal) * plotH;
              const pendingH = (bucket.pending / maxVal) * plotH;
              const completedY = baseBottom - completedH;
              const pendingY = completedY - pendingH;
              const isHovered = hoveredIdx === idx;

              return (
                <g
                  key={bucket.dateKey}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                >
                  {/* Hover column highlight */}
                  <rect
                    x={pad.left + idx * slotW + 2}
                    y={pad.top}
                    width={Math.max(slotW - 4, 1)}
                    height={plotH}
                    rx={4}
                    className={isHovered ? "fill-muted/60" : "fill-transparent"}
                  />

                  {/* Completed segment (bottom) */}
                  {bucket.completed > 0 && (
                    <rect
                      x={x}
                      y={completedY}
                      width={barW}
                      height={Math.max(completedH, 2)}
                      rx={bucket.pending > 0 ? 0 : 3}
                      className="fill-emerald-600 transition-opacity dark:fill-emerald-500"
                      opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                    />
                  )}

                  {/* Pending segment (top) */}
                  {bucket.pending > 0 && (
                    <rect
                      x={x}
                      y={pendingY}
                      width={barW}
                      height={Math.max(pendingH, 2)}
                      rx={3}
                      className="fill-amber-500 transition-opacity dark:fill-amber-400"
                      opacity={hoveredIdx !== null && !isHovered ? 0.55 : 1}
                    />
                  )}

                  {/* Total label above bar */}
                  <text
                    x={x + barW / 2}
                    y={Math.max(pad.top + 10, pendingY - 6)}
                    textAnchor="middle"
                    className="fill-muted-foreground font-mono text-[10px] tabular-nums"
                  >
                    {bucket.total}
                  </text>

                  {/* Day label */}
                  <text
                    x={x + barW / 2}
                    y={height - 6}
                    textAnchor="middle"
                    className={
                      isHovered
                        ? "fill-foreground font-mono text-[10px] font-medium"
                        : "fill-muted-foreground font-mono text-[10px]"
                    }
                  >
                    {bucket.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}

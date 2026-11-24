"use client";

import React, { useMemo, useState } from "react";
import type { KpiStats, RequestRecord } from "@/types";
import { Badge } from "@repo/ui/components/badge";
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
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { BarChart3 } from "lucide-react";

interface StatsGraphProps {
  stats: KpiStats;
  records: RequestRecord[];
}

interface DayPoint {
  dateKey: string;
  label: string;
  total: number;
  completed: number;
  pending: number;
}

function parseDay(iso?: string): { key: string; label: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const label = d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
  return { key: `${y}-${m}-${day}`, label };
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`;

  let path = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i]!;
    const p1 = points[i + 1]!;
    const cx = (p0.x + p1.x) / 2;
    path += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return path;
}

export function StatsGraph({ stats, records }: StatsGraphProps) {
  const [chartType, setChartType] = useState<"area" | "bar">("area");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo<DayPoint[]>(() => {
    const map = new Map<string, DayPoint>();
    for (const r of records) {
      const info = parseDay(r.created_at);
      if (!info) continue;
      const entry = map.get(info.key) ?? {
        dateKey: info.key,
        label: info.label,
        total: 0,
        completed: 0,
        pending: 0,
      };
      if (r.status === "completed") {
        entry.completed += 1;
      } else {
        entry.pending += 1;
      }
      entry.total += 1;
      map.set(info.key, entry);
    }

    return Array.from(map.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-14);
  }, [records]);

  const width = 720;
  const height = 220;
  const pad = { top: 16, right: 16, bottom: 28, left: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = useMemo(() => {
    const m = Math.max(...series.map((d) => d.total), 1);
    return Math.ceil(m / 2) * 2 || 2;
  }, [series]);

  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  const coords = useMemo(() => {
    const n = series.length;
    return series.map((d, i) => {
      const x =
        n === 1 ? pad.left + plotW / 2 : pad.left + (i / (n - 1)) * plotW;
      const yTotal = pad.top + plotH - (d.total / maxVal) * plotH;
      const yCompleted = pad.top + plotH - (d.completed / maxVal) * plotH;
      return { ...d, x, yTotal, yCompleted };
    });
  }, [series, plotW, plotH, maxVal, pad.left, pad.top]);

  const totalLinePath = useMemo(
    () => buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yTotal }))),
    [coords],
  );
  const completedLinePath = useMemo(
    () => buildSmoothPath(coords.map((c) => ({ x: c.x, y: c.yCompleted }))),
    [coords],
  );

  const totalAreaPath = useMemo(() => {
    if (coords.length === 0) return "";
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    const baseline = pad.top + plotH;
    return `${totalLinePath} L ${last.x} ${baseline} L ${first.x} ${baseline} Z`;
  }, [coords, totalLinePath, pad.top, plotH]);

  const activePoint =
    hoveredIdx !== null && coords[hoveredIdx]
      ? coords[hoveredIdx]
      : (coords[coords.length - 1] ?? null);

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>Request &amp; Provisioning Statistics</CardTitle>
        <CardDescription>
          Daily intake volume and provisioning completion across recent requests
        </CardDescription>
        <CardAction className="flex items-center gap-2">
          <Tabs
            value={chartType}
            onValueChange={(val) => {
              if (val === "area" || val === "bar") setChartType(val);
            }}
          >
            <TabsList>
              <TabsTrigger value="area">Trend</TabsTrigger>
              <TabsTrigger value="bar">Bars</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <span className="size-2.5 rounded-xs bg-primary" />
              <span>Total / Provisioned ({stats.completed})</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2.5 rounded-xs bg-muted-foreground/45" />
              <span>Needs Action ({stats.pending})</span>
            </span>
          </div>

          {activePoint && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
              <Badge variant="outline">{activePoint.label}</Badge>
              <span className="text-foreground font-medium">
                Total: {activePoint.total}
              </span>
              <span className="text-muted-foreground">
                Done: {activePoint.completed}
              </span>
              <span className="text-muted-foreground">
                Pending: {activePoint.pending}
              </span>
            </div>
          )}
        </div>

        {series.length === 0 ? (
          <Empty className="border py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BarChart3 />
              </EmptyMedia>
              <EmptyTitle>No statistic data yet</EmptyTitle>
              <EmptyDescription>
                Daily request statistics will appear once dated requests are
                available.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label="Request and provisioning statistics graph"
              className="h-56 w-full select-none"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id="statsAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--primary)"
                    stopOpacity="0.22"
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--primary)"
                    stopOpacity="0.01"
                  />
                </linearGradient>
              </defs>

              {/* Horizontal gridlines & Y-axis labels */}
              {yTicks.map((tick) => {
                const y = pad.top + plotH - (tick / maxVal) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={pad.left}
                      y1={y}
                      x2={width - pad.right}
                      y2={y}
                      stroke="var(--border)"
                      strokeDasharray={tick === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-muted-foreground font-mono text-[10px]"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {chartType === "area" ? (
                <>
                  {coords.length > 1 && (
                    <path d={totalAreaPath} fill="url(#statsAreaFill)" />
                  )}
                  <path
                    d={totalLinePath}
                    fill="none"
                    stroke="var(--muted-foreground)"
                    strokeOpacity="0.55"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                  <path
                    d={completedLinePath}
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="2.25"
                  />

                  {hoveredIdx !== null && coords[hoveredIdx] && (
                    <line
                      x1={coords[hoveredIdx]!.x}
                      y1={pad.top}
                      x2={coords[hoveredIdx]!.x}
                      y2={pad.top + plotH}
                      stroke="var(--border)"
                      strokeWidth="1"
                    />
                  )}

                  {coords.map((c, i) => {
                    const isActive = hoveredIdx === i;
                    return (
                      <g
                        key={c.dateKey}
                        onMouseEnter={() => setHoveredIdx(i)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={
                            c.x -
                            Math.max(plotW / Math.max(coords.length, 1) / 2, 12)
                          }
                          y={pad.top}
                          width={Math.max(
                            plotW / Math.max(coords.length, 1),
                            24,
                          )}
                          height={plotH + pad.bottom}
                          fill="transparent"
                        />
                        <circle
                          cx={c.x}
                          cy={c.yTotal}
                          r={isActive ? 4.5 : 3}
                          fill="var(--background)"
                          stroke="var(--muted-foreground)"
                          strokeWidth="1.75"
                        />
                        <circle
                          cx={c.x}
                          cy={c.yCompleted}
                          r={isActive ? 5 : 3.25}
                          fill="var(--primary)"
                          stroke="var(--background)"
                          strokeWidth="1.5"
                        />
                      </g>
                    );
                  })}
                </>
              ) : (
                <>
                  {coords.map((c, i) => {
                    const slotW = plotW / Math.max(coords.length, 1);
                    const barW = Math.min(Math.max(slotW * 0.55, 10), 28);
                    const cx =
                      coords.length === 1
                        ? pad.left + plotW / 2
                        : pad.left + i * slotW + slotW / 2;
                    const completedH = (c.completed / maxVal) * plotH;
                    const pendingH = (c.pending / maxVal) * plotH;
                    const baseline = pad.top + plotH;
                    const isActive = hoveredIdx === i;

                    return (
                      <g
                        key={c.dateKey}
                        onMouseEnter={() => setHoveredIdx(i)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={pad.left + i * slotW}
                          y={pad.top}
                          width={slotW}
                          height={plotH + pad.bottom}
                          fill={isActive ? "var(--muted)" : "transparent"}
                          fillOpacity={isActive ? 0.4 : 0}
                          rx="4"
                        />
                        {c.completed > 0 && (
                          <rect
                            x={cx - barW / 2}
                            y={baseline - completedH}
                            width={barW}
                            height={Math.max(completedH, 2)}
                            rx={c.pending > 0 ? 0 : 3}
                            fill="var(--primary)"
                          />
                        )}
                        {c.pending > 0 && (
                          <rect
                            x={cx - barW / 2}
                            y={baseline - completedH - pendingH}
                            width={barW}
                            height={Math.max(pendingH, 2)}
                            rx="3"
                            fill="var(--muted-foreground)"
                            fillOpacity="0.45"
                          />
                        )}
                      </g>
                    );
                  })}
                </>
              )}

              {/* X-axis date labels */}
              {coords.map((c, i) => {
                const slotW = plotW / Math.max(coords.length, 1);
                const x =
                  chartType === "bar" && coords.length > 1
                    ? pad.left + i * slotW + slotW / 2
                    : c.x;
                const showLabel =
                  coords.length <= 8 ||
                  i === 0 ||
                  i === coords.length - 1 ||
                  i % 2 === 0;
                if (!showLabel) return null;

                return (
                  <text
                    key={c.dateKey}
                    x={x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-muted-foreground font-mono text-[10px]"
                  >
                    {c.label}
                  </text>
                );
              })}
            </svg>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

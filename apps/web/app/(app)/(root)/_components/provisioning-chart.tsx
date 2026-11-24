"use client";

import React, { useMemo } from "react";
import type { DailyIntakeBucket, EntitlementCounts } from "@/lib/api";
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
import { Progress } from "@repo/ui/components/progress";
import { Separator } from "@repo/ui/components/separator";
import { BarChart3, Globe, Mail, Server, Shield, Wifi } from "lucide-react";

interface ProvisioningChartProps {
  stats: KpiStats;
  records: RequestRecord[];
  entitlementCounts?: EntitlementCounts;
  dailyIntake?: DailyIntakeBucket[];
}

interface DailyBucket {
  dateKey: string;
  label: string;
  completed: number;
  pending: number;
  total: number;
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

export function ProvisioningChart({
  stats,
  records,
  entitlementCounts,
  dailyIntake,
}: ProvisioningChartProps) {
  const completionPct =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  const pendingPct = stats.total > 0 ? 100 - completionPct : 0;

  const entitlements = useMemo(() => {
    const counts = entitlementCounts
      ? { ...entitlementCounts }
      : {
          ad: 0,
          mailbox: 0,
          internet: 0,
          webapp: 0,
          vpn: 0,
        };

    if (!entitlementCounts) {
      for (const r of records) {
        if (r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y")
          counts.ad += 1;
        if (r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y")
          counts.mailbox += 1;
        if (r["Internet"]?.trim().toUpperCase() === "Y") counts.internet += 1;
        if (r["External Web App"]?.trim().toUpperCase() === "Y")
          counts.webapp += 1;
        if (r["VPN (เฉพาะรังสีแพทย์)"]?.trim().toUpperCase() === "Y")
          counts.vpn += 1;
      }
    }

    const totalBase = Math.max(
      entitlementCounts ? stats.total : records.length,
      1,
    );

    return [
      {
        key: "ad",
        label: "AD Domain",
        count: counts.ad,
        pct: Math.round((counts.ad / totalBase) * 100),
        icon: Server,
      },
      {
        key: "mailbox",
        label: "Mailbox",
        count: counts.mailbox,
        pct: Math.round((counts.mailbox / totalBase) * 100),
        icon: Mail,
      },
      {
        key: "internet",
        label: "Internet",
        count: counts.internet,
        pct: Math.round((counts.internet / totalBase) * 100),
        icon: Wifi,
      },
      {
        key: "webapp",
        label: "Web App",
        count: counts.webapp,
        pct: Math.round((counts.webapp / totalBase) * 100),
        icon: Globe,
      },
      {
        key: "vpn",
        label: "VPN",
        count: counts.vpn,
        pct: Math.round((counts.vpn / totalBase) * 100),
        icon: Shield,
      },
    ];
  }, [entitlementCounts, records, stats.total]);

  const dailyBuckets = useMemo<DailyBucket[]>(() => {
    if (dailyIntake) {
      return dailyIntake.map((bucket) => ({
        dateKey: bucket.date_key,
        label: formatDateKeyLabel(bucket.date_key),
        completed: bucket.completed,
        pending: bucket.pending,
        total: bucket.total,
      }));
    }

    const map = new Map<string, DailyBucket>();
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
      if (r.status === "completed") {
        existing.completed += 1;
      } else {
        existing.pending += 1;
      }
      existing.total += 1;
      map.set(info.key, existing);
    }

    return Array.from(map.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-7);
  }, [dailyIntake, records]);

  const maxDaily = Math.max(...dailyBuckets.map((b) => b.total), 1);

  return (
    <Card size="sm">
      <CardHeader className="border-b">
        <CardTitle>Provisioning Throughput &amp; Scope</CardTitle>
        <CardDescription>
          Queue completion and entitlement distribution across all requests
        </CardDescription>
        <CardAction>
          <Badge variant="secondary" className="font-mono tabular-nums">
            {completionPct}% done
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium">Queue completion ratio</span>
            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-muted-foreground">
              <span>
                Provisioned {stats.completed} ({completionPct}%)
              </span>
              <span>
                Needs action {stats.pending} ({pendingPct}%)
              </span>
            </div>
          </div>
          <Progress
            value={completionPct}
            aria-label={`Queue completion: ${stats.completed} provisioned (${completionPct}%), ${stats.pending} pending (${pendingPct}%)`}
          />
        </div>

        <Separator />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">
                Entitlements ({entitlementCounts ? stats.total : records.length}{" "}
                total)
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                requests
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              {entitlements.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Icon className="size-3.5 text-muted-foreground" />
                        <span>{item.label}</span>
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <Progress value={item.pct} aria-label={item.label} />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Recent daily intake</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {dailyBuckets.length}d
              </span>
            </div>

            {dailyBuckets.length === 0 ? (
              <Empty className="border py-4">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <BarChart3 />
                  </EmptyMedia>
                  <EmptyTitle>No dated requests</EmptyTitle>
                  <EmptyDescription>
                    No dated requests in the recent queue.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-1 flex-col justify-end">
                <div
                  role="img"
                  aria-label="Daily request volume chart"
                  className="flex h-20 items-end gap-2 border-b px-1 pt-2 pb-1"
                >
                  {dailyBuckets.map((bucket) => {
                    const completedHeightPct = Math.round(
                      (bucket.completed / maxDaily) * 100,
                    );
                    const pendingHeightPct = Math.round(
                      (bucket.pending / maxDaily) * 100,
                    );
                    return (
                      <div
                        key={bucket.dateKey}
                        title={`${bucket.label}: ${bucket.total} total (${bucket.completed} provisioned, ${bucket.pending} pending)`}
                        className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                      >
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {bucket.total}
                        </span>
                        <div className="flex w-full max-w-8 flex-1 flex-col justify-end gap-0.5">
                          {bucket.pending > 0 && (
                            <div
                              className="w-full rounded-t-xs bg-muted-foreground/40 transition-all"
                              style={{
                                height: `${Math.max(pendingHeightPct, 8)}%`,
                              }}
                            />
                          )}
                          {bucket.completed > 0 && (
                            <div
                              className="w-full rounded-xs bg-primary transition-all"
                              style={{
                                height: `${Math.max(completedHeightPct, 8)}%`,
                              }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 px-1 pt-1.5">
                  {dailyBuckets.map((bucket) => (
                    <span
                      key={bucket.dateKey}
                      className="flex-1 truncate text-center font-mono text-[10px] text-muted-foreground"
                    >
                      {bucket.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

"use client";

import React, { useMemo } from "react";
import type { KpiStats, RequestRecord } from "@/types";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Globe, Mail, Server, Shield, Wifi } from "lucide-react";

interface ProvisioningChartProps {
  stats: KpiStats;
  records: RequestRecord[];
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

export function ProvisioningChart({ stats, records }: ProvisioningChartProps) {
  const completionPct =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  const pendingPct = stats.total > 0 ? 100 - completionPct : 0;

  const entitlements = useMemo(() => {
    const counts = {
      ad: 0,
      mailbox: 0,
      internet: 0,
      webapp: 0,
      vpn: 0,
    };

    for (const r of records) {
      if (r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y") counts.ad += 1;
      if (r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y")
        counts.mailbox += 1;
      if (r["Internet"]?.trim().toUpperCase() === "Y") counts.internet += 1;
      if (r["External Web App"]?.trim().toUpperCase() === "Y")
        counts.webapp += 1;
      if (r["VPN (เฉพาะรังสีแพทย์)"]?.trim().toUpperCase() === "Y")
        counts.vpn += 1;
    }

    const totalBase = Math.max(records.length, 1);

    return [
      {
        key: "ad",
        label: "AD Domain",
        count: counts.ad,
        pct: Math.round((counts.ad / totalBase) * 100),
        barClass: "bg-ad-blue",
        icon: Server,
      },
      {
        key: "mailbox",
        label: "Mailbox",
        count: counts.mailbox,
        pct: Math.round((counts.mailbox / totalBase) * 100),
        barClass: "bg-mail-violet",
        icon: Mail,
      },
      {
        key: "internet",
        label: "Internet",
        count: counts.internet,
        pct: Math.round((counts.internet / totalBase) * 100),
        barClass: "bg-muted-foreground",
        icon: Wifi,
      },
      {
        key: "webapp",
        label: "Web App",
        count: counts.webapp,
        pct: Math.round((counts.webapp / totalBase) * 100),
        barClass: "bg-muted-foreground",
        icon: Globe,
      },
      {
        key: "vpn",
        label: "VPN",
        count: counts.vpn,
        pct: Math.round((counts.vpn / totalBase) * 100),
        barClass: "bg-muted-foreground",
        icon: Shield,
      },
    ];
  }, [records]);

  const dailyBuckets = useMemo<DailyBucket[]>(() => {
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
  }, [records]);

  const maxDaily = Math.max(...dailyBuckets.map((b) => b.total), 1);

  return (
    <Card className="py-0 shadow-xs h-full">
      <CardHeader className="px-4 py-3 border-b border-border flex flex-row items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="text-xs sm:text-sm font-semibold text-foreground">
            Provisioning Throughput & Scope
          </CardTitle>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Queue completion and entitlement distribution across recent intake
          </p>
        </div>
        <span className="font-mono text-xs font-semibold text-done tabular-nums shrink-0">
          {completionPct}% done
        </span>
      </CardHeader>

      <CardContent className="p-4 space-y-5">
        {/* Queue Completion Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-foreground">
              Queue completion ratio
            </span>
            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-done">
                <span className="size-2 rounded-full bg-done" />
                Provisioned {stats.completed} ({completionPct}%)
              </span>
              <span className="inline-flex items-center gap-1.5 text-pending">
                <span className="size-2 rounded-full bg-pending" />
                Needs action {stats.pending} ({pendingPct}%)
              </span>
            </div>
          </div>

          <div
            role="img"
            aria-label={`Queue completion: ${stats.completed} provisioned (${completionPct}%), ${stats.pending} pending (${pendingPct}%)`}
            className="h-2.5 w-full rounded-md bg-muted overflow-hidden flex"
          >
            {completionPct > 0 && (
              <div
                className="h-full bg-done transition-all"
                style={{ width: `${completionPct}%` }}
              />
            )}
            {pendingPct > 0 && (
              <div
                className="h-full bg-pending transition-all"
                style={{ width: `${pendingPct}%` }}
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1 border-t border-border">
          {/* Entitlement Breakdown */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                Entitlements (last {records.length})
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                requests
              </span>
            </div>

            <div className="space-y-2">
              {entitlements.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
                        <Icon className="w-3 h-3 text-muted-foreground" />
                        <span>{item.label}</span>
                      </span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded ${item.barClass} transition-all`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Daily Intake Bar Chart (SVG) */}
          <div className="space-y-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                Recent daily intake
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {dailyBuckets.length}d
              </span>
            </div>

            {dailyBuckets.length === 0 ? (
              <div className="flex-1 flex items-center justify-center rounded-md border border-dashed border-border py-8 text-xs text-muted-foreground">
                No dated requests in recent queue
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-end">
                <div
                  role="img"
                  aria-label="Daily request volume chart"
                  className="h-32 flex items-end gap-2 pt-4 pb-1 px-1 border-b border-border"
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
                        className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0"
                      >
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {bucket.total}
                        </span>
                        <div className="w-full max-w-8 flex-1 flex flex-col justify-end gap-0.5">
                          {bucket.pending > 0 && (
                            <div
                              className="w-full rounded-t-xs bg-pending transition-all"
                              style={{
                                height: `${Math.max(pendingHeightPct, 8)}%`,
                              }}
                            />
                          )}
                          {bucket.completed > 0 && (
                            <div
                              className="w-full rounded-xs bg-done transition-all"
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
                <div className="flex items-center gap-2 pt-1.5 px-1">
                  {dailyBuckets.map((bucket) => (
                    <span
                      key={bucket.dateKey}
                      className="flex-1 text-center font-mono text-[10px] text-muted-foreground truncate"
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

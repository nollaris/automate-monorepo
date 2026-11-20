"use client";

import React from "react";
import Link from "next/link";
import type { AuditLog } from "@/lib/api";
import { formatThaiDateTime } from "@/lib/date";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import { StatusAlert } from "@/components/status-alert";
import { ArrowRight, History } from "lucide-react";

interface RecentLogsCardProps {
  logs: AuditLog[];
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
}

function getActionDotColor(action: string): string {
  if (action.startsWith("AUTH_")) return "bg-ad-blue";
  if (
    action.startsWith("DB_") ||
    action.includes("DELETE") ||
    action.includes("CLEAR")
  ) {
    return "bg-destructive";
  }
  if (action.startsWith("USER_")) return "bg-done";
  if (action.startsWith("SYNC_")) return "bg-mail-violet";
  return "bg-muted-foreground";
}

export function RecentLogsCard({
  logs,
  isLoading,
  isError,
  errorMessage,
}: RecentLogsCardProps) {
  return (
    <Card className="py-0 shadow-xs h-full flex flex-col">
      <CardHeader className="px-4 py-3 border-b border-border flex flex-row items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <History className="w-3.5 h-3.5 text-muted-foreground" />
          <CardTitle className="text-xs sm:text-sm font-semibold text-foreground">
            Recent Activity Logs
          </CardTitle>
        </div>
        <Link
          href="/logs"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        >
          <span>View all</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </CardHeader>

      <CardContent className="p-0 flex-1">
        {isError ? (
          <div className="p-4">
            <StatusAlert
              tone="error"
              message={errorMessage || "Failed to load recent activity logs."}
            />
          </div>
        ) : isLoading ? (
          <div className="divide-y divide-border/70">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="px-4 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-muted-foreground">
            No recent audit events recorded.
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {logs.map((log) => {
              const isSuccess = log.status === "success";
              return (
                <li
                  key={log.id}
                  className="px-4 py-2.5 flex items-start justify-between gap-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`size-1.5 rounded-full shrink-0 ${getActionDotColor(
                          log.action,
                        )}`}
                      />
                      <span className="font-mono text-xs font-medium text-foreground truncate">
                        {log.action}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono">
                      <span>{log.username || "System"}</span>
                      {log.target_type && (
                        <span className="truncate">
                          · {log.target_type}
                          {log.target_id ? `:${log.target_id}` : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-0.5">
                    <span
                      className={`block font-mono text-[10px] font-medium ${
                        isSuccess ? "text-done" : "text-destructive"
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="block font-mono text-[10px] text-muted-foreground tabular-nums">
                      {formatThaiDateTime(log.timestamp)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import type { AuditLog } from "@/lib/api";
import { formatThaiDateTime } from "@/lib/date";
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
import { StatusAlert } from "@/components/status-alert";
import { ArrowRight, History } from "lucide-react";

interface RecentLogsCardProps {
  logs: AuditLog[];
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
}

export function RecentLogsCard({
  logs,
  isLoading,
  isError,
  errorMessage,
}: RecentLogsCardProps) {
  return (
    <Card className="h-full">
      <CardHeader className="border-b">
        <CardTitle>Recent Activity Logs</CardTitle>
        <CardDescription>Latest audit events across the desk</CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href="/logs" />}
          >
            <span>View all</span>
            <ArrowRight />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex-1 p-0">
        {isError ? (
          <div className="p-4">
            <StatusAlert
              tone="error"
              message={errorMessage || "Failed to load recent activity logs."}
            />
          </div>
        ) : isLoading ? (
          <div className="divide-y">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="space-y-1.5 px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <History />
              </EmptyMedia>
              <EmptyTitle>No activity logs</EmptyTitle>
              <EmptyDescription>
                No recent audit events recorded.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y">
            {logs.map((log) => {
              const isSuccess = log.status === "success";
              return (
                <li
                  key={log.id}
                  className="flex items-start justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-muted/30"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="truncate font-mono text-xs font-medium">
                      {log.action}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                      <span>{log.username || "System"}</span>
                      {log.target_type && (
                        <span className="truncate">
                          · {log.target_type}
                          {log.target_id ? `:${log.target_id}` : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge variant={isSuccess ? "secondary" : "destructive"}>
                      {log.status}
                    </Badge>
                    <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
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

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/app/_lib/auth-context";
import { auditService } from "@/lib/api";
import { logKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
import { StatusAlert } from "@/components/status-alert";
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
import { ArrowLeft, Check, Copy, ShieldAlert } from "lucide-react";

function serializeDetails(
  val: string | Record<string, unknown> | null,
): string {
  if (!val) return "";
  if (typeof val === "object") {
    return JSON.stringify(val, null, 2);
  }
  return val;
}

function formatJson(val: string | Record<string, unknown> | null): string {
  if (!val) return "";
  if (typeof val === "object") {
    return JSON.stringify(val, null, 2);
  }
  try {
    const parsed = JSON.parse(val);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return val;
  }
}

export default function LogDetailPage() {
  const params = useParams();
  const id = (params?.id as string | undefined) ?? "";

  const { user } = useAuth();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";
  const [copied, setCopied] = useState(false);

  const {
    data: log,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: logKeys.detail(id),
    queryFn: ({ signal }) => auditService.getLog(id, signal),
    enabled: canViewLogs && Boolean(id),
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const handleCopyDetails = (val: string | Record<string, unknown> | null) => {
    const text = serializeDetails(val);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!canViewLogs) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>Access restricted</EmptyTitle>
              <EmptyDescription>
                Audit logs are strictly restricted to administrators and audit
                roles.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/logs" />}
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to Audit Logs</span>
        </Button>
      </div>

      {isLoading && (
        <div className="space-y-4" aria-busy="true">
          <Card>
            <CardHeader className="border-b">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="border-b">
              <Skeleton className="h-5 w-36" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-44 w-full" />
            </CardContent>
          </Card>
        </div>
      )}

      {isError && (
        <StatusAlert
          tone="error"
          message={
            error instanceof Error
              ? error.message
              : "Failed to load audit log detail"
          }
        />
      )}

      {!isLoading && !isError && log && (
        <>
          <Card>
            <CardHeader className="border-b">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Audit Event #{log.id}</CardTitle>
                <Badge variant="outline" className="font-mono">
                  {log.action}
                </Badge>
                <Badge
                  variant={
                    log.status === "success" ? "secondary" : "destructive"
                  }
                >
                  {log.status.toUpperCase()}
                </Badge>
              </div>
              <CardDescription className="font-mono text-xs">
                {formatThaiDateTime(log.timestamp, { includeSeconds: true })}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 md:grid-cols-4">
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Event ID
                </span>
                <span className="font-mono font-semibold">#{log.id}</span>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Actor
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-medium">
                    {log.username || "System"}
                  </span>
                  {log.role && (
                    <Badge variant="secondary" className="font-mono uppercase">
                      {log.role}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  Target
                </span>
                <span className="font-mono text-muted-foreground">
                  {log.target_type || "-"}
                  {log.target_id ? `:${log.target_id}` : ""}
                </span>
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] text-muted-foreground">
                  IP Address
                </span>
                <span className="font-mono text-muted-foreground">
                  {log.ip_address || "internal"}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b">
              <CardTitle className="text-sm">Event Payload</CardTitle>
              <CardAction>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => handleCopyDetails(log.details)}
                  disabled={!log.details}
                >
                  {copied ? (
                    <Check data-icon="inline-start" />
                  ) : (
                    <Copy data-icon="inline-start" />
                  )}
                  <span>{copied ? "Copied" : "Copy payload"}</span>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              <pre className="max-h-96 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-100">
                {log.details
                  ? formatJson(log.details)
                  : "(No additional payload recorded)"}
              </pre>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

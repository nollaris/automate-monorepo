import React from "react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { badgeVariants } from "@repo/ui/components/badge";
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
import { CopyButton } from "@/components/copy-button";
import { BreadcrumbLabel } from "@/providers/breadcrumb-provider";
import { AlertTriangle, ShieldAlert, Terminal } from "lucide-react";
import { getServerSyncHistoryItem } from "../_lib/sync-server-service";
import { sanitizeSyncLogLine } from "../_lib/sanitize-log";
import { getSyncScopeLabel } from "@/lib/display-labels";
import {
  formatSyncTimestamp,
  getStatusLabel,
  getStatusVariant,
  getSuccessFailureCounts,
  getSyncSourceLabel,
} from "../_lib/sync-status";

function formatDuration(startedAt?: string | null, finishedAt?: string | null) {
  if (!startedAt || !finishedAt) return "-";
  const start = new Date(startedAt).getTime();
  const end = new Date(finishedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return "-";
  const totalSeconds = Math.round((end - start) / 1000);
  if (totalSeconds < 60) return `${totalSeconds} วินาที`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes} นาที ${seconds} วินาที`;
}

export async function SyncDetail({ id }: { id: string }) {
  const user = await getServerCurrentUser();
  const canSync = user?.role === "admin";

  if (!canSync) {
    return (
      <>
        <BreadcrumbLabel label="ไม่มีสิทธิ์เข้าถึง" isError />
        <Card className="mx-auto my-12 max-w-md">
          <CardContent>
            <Empty className="py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ShieldAlert />
                </EmptyMedia>
                <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
                <EmptyDescription>
                  รายละเอียดการซิงก์ข้อมูลเปิดให้ดูได้เฉพาะผู้ดูแลระบบเท่านั้น
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      </>
    );
  }

  const { data: item, error } = await getServerSyncHistoryItem(id);

  if (error || !item) {
    return (
      <>
        <BreadcrumbLabel label={null} isError />
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>ไม่สามารถโหลดรายละเอียดงานซิงก์ได้</AlertTitle>
          <AlertDescription>
            {error || "ไม่พบประวัติการทำงานซิงก์รายการนี้"}
          </AlertDescription>
        </Alert>
      </>
    );
  }

  const sanitizedLogs = item.logs
    ? item.logs
        .split(/\r?\n/)
        .filter((line) => line.trim() !== "")
        .map((line) => sanitizeSyncLogLine(line))
    : [];

  const counts = getSuccessFailureCounts(item);

  return (
    <div className="w-full space-y-4">
      <BreadcrumbLabel label={`งานซิงก์ #${item.id.slice(0, 8)}`} />
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="font-mono text-sm font-semibold">
              งานซิงก์ #{item.id.slice(0, 8)}
            </CardTitle>
            <span
              data-slot="badge"
              className={badgeVariants({ variant: "outline" })}
            >
              {getSyncScopeLabel(item.scope)}
            </span>
            <span
              data-slot="badge"
              className={badgeVariants({
                variant: getStatusVariant(item.status),
              })}
            >
              {getStatusLabel(item.status)}
            </span>
          </div>
          <CardDescription className="font-mono text-xs">
            {item.id}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              เวลาเริ่ม
            </span>
            <span className="font-mono tabular-nums">
              {formatSyncTimestamp(item.started_at)}
            </span>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              เวลาเสร็จ
            </span>
            <span className="font-mono tabular-nums">
              {formatSyncTimestamp(item.finished_at)}
            </span>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              ระยะเวลา
            </span>
            <span className="font-mono tabular-nums">
              {formatDuration(item.started_at, item.finished_at)}
            </span>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              คำขอ (สำเร็จ / ล้มเหลว)
            </span>
            <span className="font-mono tabular-nums">
              <span className="font-medium text-foreground">
                {counts.success}
              </span>
              <span className="mx-1 text-muted-foreground">/</span>
              <span
                className={
                  counts.failure > 0
                    ? "font-medium text-destructive"
                    : "text-muted-foreground"
                }
              >
                {counts.failure}
              </span>
            </span>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              แหล่งที่มา
            </span>
            <span>{getSyncSourceLabel(item)}</span>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              สั่งทำงานโดย
            </span>
            <span className="font-mono">{item.triggered_by || "-"}</span>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <span className="block text-xs text-muted-foreground">
              ข้อความสรุปผล
            </span>
            <span className="text-foreground">{item.message || "-"}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Terminal className="size-4 text-muted-foreground" />
            <span>บันทึกการทำงาน</span>
          </CardTitle>
          {sanitizedLogs.length > 0 && (
            <CardAction>
              <CopyButton
                text={sanitizedLogs.join("\n")}
                label="คัดลอกบันทึก"
                variant="ghost"
                size="xs"
              />
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          <div className="max-h-96 space-y-0.5 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100">
            {sanitizedLogs.length > 0 ? (
              sanitizedLogs.map((line, i) => (
                <div
                  key={i}
                  className="rounded px-1 py-0.5 whitespace-pre-wrap break-all hover:bg-zinc-900/60"
                >
                  <span className="mr-2 select-none text-zinc-500">›</span>
                  <span
                    className={line.includes("ERROR") ? "text-destructive" : ""}
                  >
                    {line}
                  </span>
                </div>
              ))
            ) : (
              <div className="py-4 text-center italic text-zinc-400">
                ไม่มีบันทึกการทำงานในงานนี้
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

import React from "react";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { formatThaiDateTime } from "@/lib/date";
import {
  getAuditActionLabel,
  getLogStatusLabel,
  getRoleLabel,
} from "@/lib/display-labels";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { badgeVariants } from "@repo/ui/components/badge";
import { cn } from "@repo/ui/lib/utils";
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
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { getServerAuditLog } from "../_lib/log-server-service";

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

export async function LogDetail({ id }: { id: string }) {
  const user = await getServerCurrentUser();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  if (!canViewLogs) {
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
                  บันทึกการใช้งานเปิดให้ดูได้เฉพาะผู้ดูแลระบบและผู้ตรวจสอบเท่านั้น
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      </>
    );
  }

  const { data: log, error } = await getServerAuditLog(id);

  if (error || !log) {
    return (
      <>
        <BreadcrumbLabel label={null} isError />
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>ไม่สามารถโหลดรายละเอียดบันทึกการใช้งานได้</AlertTitle>
          <AlertDescription>
            {error || "ไม่พบบันทึกการใช้งานรายการนี้ในระบบ"}
          </AlertDescription>
        </Alert>
      </>
    );
  }

  const serializedPayload = serializeDetails(log.details);

  return (
    <div className="w-full space-y-4">
      <BreadcrumbLabel label={`เหตุการณ์ #${log.id}`} />
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-sm font-semibold">
              บันทึกเหตุการณ์ #{log.id}
            </CardTitle>
            <span
              data-slot="badge"
              className={badgeVariants({ variant: "outline" })}
            >
              {getAuditActionLabel(log.action)}
            </span>
            <span
              data-slot="badge"
              className={badgeVariants({
                variant: log.status === "success" ? "secondary" : "destructive",
              })}
            >
              {getLogStatusLabel(log.status)}
            </span>
          </div>
          <CardDescription className="font-mono text-xs">
            {formatThaiDateTime(log.timestamp, { includeSeconds: true })}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 md:grid-cols-4">
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              รหัสเหตุการณ์
            </span>
            <span className="font-mono font-semibold">#{log.id}</span>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              รหัสกิจกรรม
            </span>
            <span className="font-mono font-medium">{log.action}</span>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              ผู้ดำเนินการ
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-medium">
                {log.username || "ระบบ"}
              </span>
              {log.role && (
                <span
                  data-slot="badge"
                  className={cn(badgeVariants({ variant: "secondary" }))}
                >
                  {getRoleLabel(log.role)}
                </span>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <span className="block text-xs text-muted-foreground">
              เป้าหมาย
            </span>
            <span className="font-mono text-muted-foreground">
              {log.target_type || "-"}
              {log.target_id ? `:${log.target_id}` : ""}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-sm font-semibold">
            ข้อมูลเพิ่มเติม
          </CardTitle>
          {log.details && (
            <CardAction>
              <CopyButton
                text={serializedPayload}
                label="คัดลอกข้อมูล"
                variant="ghost"
                size="xs"
              />
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          <pre className="max-h-96 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100">
            {log.details ? formatJson(log.details) : "(ไม่มีข้อมูลเพิ่มเติม)"}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}

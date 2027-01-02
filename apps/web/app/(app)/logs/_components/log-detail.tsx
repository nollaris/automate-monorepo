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
import { AccessDeniedCard } from "@/components/access-denied-card";
import { CopyButton } from "@/components/copy-button";
import { StatusBadge } from "@/components/status-badge";
import { BreadcrumbLabel } from "@/providers/breadcrumb-provider";
import { AlertTriangle } from "lucide-react";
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
        <AccessDeniedCard description="บันทึกการใช้งานเปิดให้ดูได้เฉพาะผู้ดูแลระบบและผู้ตรวจสอบเท่านั้น" />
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
      <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1 border-b border-border px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-sm font-semibold text-foreground">
              บันทึกเหตุการณ์ <span className="font-mono">#{log.id}</span>
            </h2>
            <span
              data-slot="badge"
              className={badgeVariants({ variant: "outline" })}
            >
              {getAuditActionLabel(log.action)}
            </span>
            <StatusBadge
              status={log.status}
              size="xs"
              label={getLogStatusLabel(log.status)}
            />
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            {formatThaiDateTime(log.timestamp, { includeSeconds: true })}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 p-6 text-xs sm:grid-cols-2 md:grid-cols-4">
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
        </div>
      </section>

      <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="flex items-center justify-between gap-2 border-b border-border px-6 py-4">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            ข้อมูลเพิ่มเติม
          </h2>
          {log.details && (
            <CopyButton
              text={serializedPayload}
              label="คัดลอกข้อมูล"
              variant="ghost"
              size="xs"
            />
          )}
        </div>
        <div className="p-6">
          <pre className="max-h-96 overflow-x-auto whitespace-pre-wrap break-all rounded-[var(--radius-panel)] border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100">
            {log.details ? formatJson(log.details) : "(ไม่มีข้อมูลเพิ่มเติม)"}
          </pre>
        </div>
      </section>
    </div>
  );
}

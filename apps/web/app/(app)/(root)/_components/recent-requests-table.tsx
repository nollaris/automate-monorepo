import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types/domain";
import { formatThaiDateTime } from "@/lib/date";
import { ScopeBadgesList } from "@/components/scope-badges";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { CheckCircle2, Inbox } from "lucide-react";

interface RecentRequestsTableProps {
  records: RequestRecord[];
  pendingCount: number;
  totalCount: number;
  showSyncLink?: boolean;
}

function getHospitalLabel(record: RequestRecord): string {
  const hospitals = record.hospitals ?? [];
  if (hospitals.length > 0) {
    const first = hospitals[0]?.name_th || hospitals[0]?.code || "";
    if (!first) return "-";
    return hospitals.length > 1 ? `${first} +${hospitals.length - 1}` : first;
  }
  return (record["โรงพยาบาล"] || "").trim() || "-";
}

function hasWarning(record: RequestRecord): boolean {
  return Boolean((record.proxy_parse_warning || "").trim());
}

function isUnassigned(record: RequestRecord): boolean {
  return Array.isArray(record.assignees) && record.assignees.length === 0;
}

export function RecentRequestsTable({
  records,
  pendingCount,
  totalCount,
  showSyncLink = false,
}: RecentRequestsTableProps) {
  return (
    <section
      aria-label="คิวคำขอที่ต้องดำเนินการ"
      className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
        <div className="space-y-0.5">
          <h2 className="font-heading text-base font-semibold text-foreground">
            คิวคำขอที่ต้องดำเนินการ
          </h2>
          {pendingCount > records.length && records.length > 0 && (
            <p className="text-xs text-muted-foreground">
              แสดง {records.length.toLocaleString("th-TH")}{" "}
              รายการล่าสุดจากคิวค้างทั้งหมด {pendingCount.toLocaleString("th-TH")}{" "}
              รายการ
            </p>
          )}
        </div>
        <Link
          href="/requests"
          className="inline-flex min-h-9 items-center text-xs font-medium text-primary hover:underline"
        >
          ดูทั้งหมด {pendingCount.toLocaleString("th-TH")} รายการ
        </Link>
      </div>

      {records.length === 0 ? (
        <EmptyState
          icon={totalCount > 0 ? <CheckCircle2 /> : <Inbox />}
          title={
            totalCount > 0 ? "ไม่มีคำขอค้างในคิว" : "ยังไม่มีคำขอในระบบ"
          }
          description={
            totalCount > 0
              ? "ดำเนินการคำขอที่ค้างอยู่ครบแล้ว สามารถดูย้อนหลังได้ที่ประวัติคำขอ"
              : "สั่งซิงก์ข้อมูลเพื่อดึงคำขอใหม่เข้าระบบ"
          }
          action={
            <>
              {totalCount > 0 && (
                <Link
                  href="/history"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "min-h-9",
                  )}
                >
                  ดูประวัติคำขอ
                </Link>
              )}
              {showSyncLink && (
                <Link
                  href="/sync"
                  className={cn(
                    buttonVariants({
                      variant: totalCount > 0 ? "ghost" : "outline",
                      size: "sm",
                    }),
                    "min-h-9",
                  )}
                >
                  ไปหน้าซิงก์ข้อมูล
                </Link>
              )}
            </>
          }
        />
      ) : (
        <>
          {/* Mobile stacked cards */}
          <ul className="divide-y divide-border sm:hidden">
            {records.map((record, idx) => {
              const refNo = record["Ref No"];
              const targetKey = record.id ?? encodeURIComponent(refNo);
              const enName = (record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "").trim();
              const thName = (record["ชื่อผู้ขอ (ภาษาไทย)"] || "").trim();
              const hospitalLabel = getHospitalLabel(record);
              const unassigned = isUnassigned(record);
              const warning = hasWarning(record);

              return (
                <li key={refNo || String(idx)} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/requests/${targetKey}`}
                      className="text-xs font-semibold text-foreground tabular-nums hover:text-primary hover:underline"
                    >
                      {refNo}
                    </Link>
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                      {formatThaiDateTime(record.created_at)}
                    </span>
                  </div>

                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">
                      {enName || thName || "-"}
                    </p>
                    {enName && thName && (
                      <p className="text-xs text-muted-foreground">{thName}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {hospitalLabel}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <ScopeBadgesList record={record} />
                    {unassigned && (
                      <StatusBadge
                        tone="pending"
                        size="xs"
                        label="ยังไม่มอบหมาย"
                      />
                    )}
                    {warning && (
                      <span title={record.proxy_parse_warning}>
                        <StatusBadge
                          tone="rejected"
                          size="xs"
                          label="ตรวจข้อมูล"
                        />
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/requests/${targetKey}`}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "min-h-11 w-full justify-center",
                    )}
                  >
                    ดำเนินการ
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-xs font-medium text-muted-foreground">
                  <th scope="col" className="px-5 py-2.5 whitespace-nowrap">
                    เลขที่คำขอ
                  </th>
                  <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                    ผู้ขอ / โรงพยาบาล
                  </th>
                  <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                    สิทธิ์ที่ขอ
                  </th>
                  <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                    วันที่รับเรื่อง
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-2.5 text-right whitespace-nowrap"
                  >
                    <span className="sr-only">ดำเนินการ</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {records.map((record, idx) => {
                  const refNo = record["Ref No"];
                  const targetKey = record.id ?? encodeURIComponent(refNo);
                  const enName = (
                    record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || ""
                  ).trim();
                  const thName = (record["ชื่อผู้ขอ (ภาษาไทย)"] || "").trim();
                  const hospitalLabel = getHospitalLabel(record);
                  const unassigned = isUnassigned(record);
                  const warning = hasWarning(record);

                  return (
                    <tr
                      key={refNo || String(idx)}
                      className="transition-colors hover:bg-muted/40"
                    >
                      <td className="px-5 py-3 align-middle whitespace-nowrap">
                        <Link
                          href={`/requests/${targetKey}`}
                          className="font-mono text-xs font-medium text-foreground tabular-nums hover:text-primary hover:underline"
                        >
                          {refNo}
                        </Link>
                      </td>
                      <td className="max-w-64 px-4 py-3.5 align-middle">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {enName || thName || "-"}
                        </p>
                        {enName && thName && (
                          <p className="truncate text-xs text-muted-foreground">
                            {thName}
                          </p>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span className="truncate">{hospitalLabel}</span>
                          {unassigned && (
                            <StatusBadge
                              tone="pending"
                              size="xs"
                              label="ยังไม่มอบหมาย"
                            />
                          )}
                          {warning && (
                            <span title={record.proxy_parse_warning}>
                              <StatusBadge
                                tone="rejected"
                                size="xs"
                                label="ตรวจข้อมูล"
                              />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <ScopeBadgesList record={record} />
                      </td>
                      <td className="px-4 py-3.5 align-middle text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatThaiDateTime(record.created_at)}
                      </td>
                      <td className="px-6 py-3.5 text-right align-middle whitespace-nowrap">
                        <Link
                          href={`/requests/${targetKey}`}
                          className={cn(
                            buttonVariants({ variant: "outline" }),
                            "min-h-11 px-4",
                          )}
                        >
                          ดำเนินการ
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

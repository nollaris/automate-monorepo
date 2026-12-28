import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types/domain";
import { formatThaiDateTime } from "@/lib/date";
import { ScopeBadgesList } from "@/components/scope-badges";
import { Badge } from "@repo/ui/components/badge";
import { buttonVariants } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { cn } from "@repo/ui/lib/utils";
import { AlertTriangle, CheckCircle2, Inbox } from "lucide-react";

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
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-foreground">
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
          className="inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline"
        >
          ดูทั้งหมด {pendingCount.toLocaleString("th-TH")} รายการ
        </Link>
      </div>

      {records.length === 0 ? (
        <div className="px-6 py-10">
          <Empty className="py-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {totalCount > 0 ? <CheckCircle2 /> : <Inbox />}
              </EmptyMedia>
              <EmptyTitle>
                {totalCount > 0 ? "ไม่มีคำขอค้างในคิว" : "ยังไม่มีคำขอในระบบ"}
              </EmptyTitle>
              <EmptyDescription>
                {totalCount > 0
                  ? "ดำเนินการคำขอที่ค้างอยู่ครบแล้ว สามารถดูย้อนหลังได้ที่ประวัติคำขอ"
                  : "สั่งซิงก์ข้อมูลเพื่อดึงคำขอใหม่เข้าระบบ"}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row flex-wrap justify-center gap-2">
              {totalCount > 0 && (
                <Link
                  href="/history"
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "min-h-10",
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
                    }),
                    "min-h-10",
                  )}
                >
                  ไปหน้าซิงก์ข้อมูล
                </Link>
              )}
            </EmptyContent>
          </Empty>
        </div>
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
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300"
                      >
                        ยังไม่มอบหมาย
                      </Badge>
                    )}
                    {warning && (
                      <Badge
                        variant="outline"
                        title={record.proxy_parse_warning}
                        className="border-destructive/40 bg-destructive/10 text-destructive"
                      >
                        <AlertTriangle
                          data-icon="inline-start"
                          className="size-3"
                        />
                        ตรวจข้อมูล
                      </Badge>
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
                <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                  <th scope="col" className="px-6 py-3 whitespace-nowrap">
                    เลขที่คำขอ
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    ผู้ขอ / โรงพยาบาล
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    สิทธิ์ที่ขอ
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    วันที่รับเรื่อง
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-right whitespace-nowrap"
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
                      <td className="px-6 py-3.5 align-middle whitespace-nowrap">
                        <Link
                          href={`/requests/${targetKey}`}
                          className="text-xs font-medium text-foreground tabular-nums hover:text-primary hover:underline"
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
                            <Badge
                              variant="outline"
                              className="h-4 border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300"
                            >
                              ยังไม่มอบหมาย
                            </Badge>
                          )}
                          {warning && (
                            <Badge
                              variant="outline"
                              title={record.proxy_parse_warning}
                              className="h-4 border-destructive/40 bg-destructive/10 px-1.5 text-[10px] text-destructive"
                            >
                              <AlertTriangle
                                data-icon="inline-start"
                                className="size-2.5"
                              />
                              ตรวจข้อมูล
                            </Badge>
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

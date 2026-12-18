import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types/domain";
import { formatThaiTime } from "@/lib/date";
import { ENTITLEMENT_SCOPES } from "@/components/scope-badges";
import { buttonVariants } from "@repo/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { cn } from "@repo/ui/lib/utils";
import { Inbox } from "lucide-react";

interface RecentRequestsTableProps {
  records: RequestRecord[];
  pendingCount: number;
}

export function RecentRequestsTable({
  records,
  pendingCount,
}: RecentRequestsTableProps) {
  return (
    <section
      aria-label="คิวที่ต้องดำเนินการ"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-5">
        <h2 className="text-base font-semibold text-foreground">
          คิวที่ต้องดำเนินการ
        </h2>
        <Link
          href="/requests"
          className="inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline"
        >
          ดูทั้งหมด {pendingCount.toLocaleString()} รายการ
        </Link>
      </div>

      {records.length === 0 ? (
        <div className="px-6 py-10">
          <Empty className="py-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Inbox />
              </EmptyMedia>
              <EmptyTitle>ไม่มีคำขอค้างในคิว</EmptyTitle>
              <EmptyDescription>
                นำเข้าไฟล์คำขอหรือสั่งซิงก์ข้อมูลเพื่อดึงคำขอใหม่เข้าระบบ
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                <th scope="col" className="px-6 py-3 whitespace-nowrap">
                  เลขที่คำขอ
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  ผู้ขอ
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  สิทธิ์ที่ขอ
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  เวลา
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
                const enName = (record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "").trim();
                const thName = (record["ชื่อผู้ขอ (ภาษาไทย)"] || "").trim();
                const grantedScopes = ENTITLEMENT_SCOPES.filter((scope) => {
                  const val = record[scope.recordKey];
                  return (
                    typeof val === "string" && val.trim().toUpperCase() === "Y"
                  );
                });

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
                    <td className="max-w-56 px-4 py-3.5 align-middle">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {enName || thName || "-"}
                      </p>
                      {enName && thName && (
                        <p className="truncate text-xs text-muted-foreground">
                          {thName}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      {grantedScopes.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {grantedScopes.map((scope) => (
                            <span
                              key={scope.id}
                              className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
                            >
                              {scope.shortLabel}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatThaiTime(record.created_at)}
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
      )}
    </section>
  );
}

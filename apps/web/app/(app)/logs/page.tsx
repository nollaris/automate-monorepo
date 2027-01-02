import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { PageHeader } from "@/components/page-header";
import { LogsDataTable } from "./_components/logs-data-table";
import { LogsTableSkeleton } from "./_components/logs-skeleton";
import { getServerAuditLogs } from "./_lib/log-server-service";

export const metadata: Metadata = {
  title: "บันทึกการใช้งาน",
};

const VALID_LIMITS = [20, 50, 100];

function readSingle(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function LogsTableLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawPage = Number(readSingle(sp.page));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const rawLimit = Number(readSingle(sp.limit));
  const limit = VALID_LIMITS.includes(rawLimit) ? rawLimit : 20;
  const search = readSingle(sp.search)?.trim() || undefined;
  const action = readSingle(sp.action)?.trim() || undefined;

  const { data } = await getServerAuditLogs({ page, limit, search, action });

  return (
    <LogsDataTable
      initialData={data ?? undefined}
      initialFilters={{ page, limit, search, action }}
    />
  );
}

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getServerCurrentUser();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  if (!canViewLogs) {
    return (
      <AccessDeniedCard description="บันทึกการใช้งานเปิดให้ดูได้เฉพาะผู้ดูแลระบบและผู้ตรวจสอบเท่านั้น" />
    );
  }

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="บันทึกการใช้งาน"
        description="บันทึกประวัติการเข้าสู่ระบบ การจัดการผู้ใช้งาน การซิงก์ข้อมูล และกิจกรรมฐานข้อมูล"
      />

      <Suspense fallback={<LogsTableSkeleton />}>
        <LogsTableLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

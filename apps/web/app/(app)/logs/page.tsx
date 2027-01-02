import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { ShieldAlert } from "lucide-react";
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

async function LogsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getServerCurrentUser();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  if (!canViewLogs) {
    return (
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
    );
  }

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

export default function LogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-foreground">
            บันทึกการใช้งาน
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            บันทึกประวัติการเข้าสู่ระบบ การจัดการผู้ใช้งาน การซิงก์ข้อมูล
            และกิจกรรมฐานข้อมูล
          </p>
        </div>
      </div>

      <Suspense fallback={<LogsTableSkeleton />}>
        <LogsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

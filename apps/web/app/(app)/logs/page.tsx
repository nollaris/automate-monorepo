import { Suspense } from "react";
import type { Metadata } from "next";
import { LogsDataTable } from "@/features/logs/components/logs-data-table";
import { LogsTableSkeleton } from "@/features/logs/components/logs-skeleton";

export const metadata: Metadata = {
  title: "บันทึกการใช้งาน",
};

export default function LogsPage() {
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
        <LogsDataTable />
      </Suspense>
    </div>
  );
}

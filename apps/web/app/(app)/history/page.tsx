import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { getServerRequestsQueue } from "@/app/(app)/requests/_lib/request-server-service";
import RequestsQueue from "@/components/requests/requests-queue";
import { RequestsQueueSkeleton } from "@/components/requests/requests-skeleton";
import {
  parseRequestScope,
  parseRequestSort,
  parseRequestSortOption,
} from "@/lib/request-filters";
import { buttonVariants } from "@repo/ui/components/button";
import { PageHeader } from "@/components/page-header";
import { FileSpreadsheet } from "lucide-react";

export const metadata: Metadata = {
  title: "ประวัติคำขอ",
};

function readSingle(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function HistoryLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, sp] = await Promise.all([getServerCurrentUser(), searchParams]);
  const isOperator = user?.role === "operator";
  const rawPage = Number(readSingle(sp.page));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const q = readSingle(sp.q) ?? readSingle(sp.search) ?? "";
  const scope = parseRequestScope(readSingle(sp.scope));
  const hospital = readSingle(sp.hospital) ?? "all";
  const assignee = isOperator ? undefined : (readSingle(sp.assignee) ?? "all");
  const sortOption = parseRequestSortOption(readSingle(sp.sort));
  const { sortBy, order } = parseRequestSort(sortOption);

  const initialData = await getServerRequestsQueue({
    page,
    limit: 20,
    q,
    status: "completed",
    scope,
    hospital,
    assignee,
    sortBy,
    order,
  });

  return (
    <RequestsQueue
      mode="history"
      showHeader={false}
      showActions={false}
      initialData={initialData.list ?? undefined}
      initialFilters={initialData.filters ?? undefined}
      initialParams={{
        page,
        limit: 20,
        q,
        status: "completed",
        scope,
        hospital,
        assignee,
        sortBy,
        order,
      }}
    />
  );
}

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getServerCurrentUser();
  const isOperator = user?.role === "operator";

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="ประวัติคำขอ"
        description={
          isOperator
            ? "คำขอที่ดำเนินการเสร็จสิ้นแล้วในโรงพยาบาลที่คุณรับผิดชอบ"
            : "คำขอเปิดสิทธิ์ที่ดำเนินการเสร็จสิ้นและปิดงานแล้ว"
        }
        actions={
          <a
            href="/api/v1/exports"
            download
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <FileSpreadsheet data-icon="inline-start" />
            <span>ส่งออกข้อมูล</span>
          </a>
        }
      />

      <Suspense
        fallback={
          <RequestsQueueSkeleton
            mode="history"
            showHeader={false}
            showActions={false}
          />
        }
      >
        <HistoryLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

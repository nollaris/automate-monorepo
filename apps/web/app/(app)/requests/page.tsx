import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AutoAssignButton } from "@/components/requests/auto-assign-button";
import RequestsQueue from "@/components/requests/requests-queue";
import { RequestsQueueSkeleton } from "@/components/requests/requests-skeleton";
import {
  parseRequestScope,
  parseRequestSort,
  parseRequestSortOption,
} from "@/lib/request-filters";
import { buttonVariants } from "@repo/ui/components/button";
import { FileSpreadsheet } from "lucide-react";
import { getServerRequestsQueue } from "./_lib/request-server-service";

export const metadata: Metadata = {
  title: "คิวคำขอ",
};

function readSingle(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function RequestsLoader({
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
    status: "pending",
    scope,
    hospital,
    assignee,
    sortBy,
    order,
  });

  return (
    <RequestsQueue
      mode="pending"
      showHeader={false}
      showActions={false}
      initialData={initialData.list ?? undefined}
      initialFilters={initialData.filters ?? undefined}
      initialParams={{
        page,
        limit: 20,
        q,
        status: "pending",
        scope,
        hospital,
        assignee,
        sortBy,
        order,
      }}
    />
  );
}

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getServerCurrentUser();
  const isAdmin = user?.role === "admin";
  const isOperator = user?.role === "operator";

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-foreground">คิวคำขอ</h1>
          <p className="text-xs text-muted-foreground">
            {isOperator
              ? "คำขอที่รอดำเนินการในโรงพยาบาลที่คุณรับผิดชอบ"
              : "คิวคำขอเปิดสิทธิ์บัญชีโดเมนและกล่องจดหมายที่รอดำเนินการ"}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isAdmin && <AutoAssignButton />}
          <a
            href="/api/v1/exports"
            download
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <FileSpreadsheet data-icon="inline-start" />
            <span>ส่งออกข้อมูล</span>
          </a>
        </div>
      </header>

      <Suspense
        fallback={
          <RequestsQueueSkeleton
            mode="pending"
            showHeader={false}
            showActions={false}
          />
        }
      >
        <RequestsLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

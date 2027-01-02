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

export const metadata: Metadata = {
  title: "ประวัติคำขอ",
};

function readSingle(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function HistoryLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, sp] = await Promise.all([
    getServerCurrentUser(),
    searchParams,
  ]);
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
      initialData={initialData.list ?? undefined}
      initialSummary={initialData.summary ?? undefined}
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

export default function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<RequestsQueueSkeleton mode="history" />}>
      <HistoryLoader searchParams={searchParams} />
    </Suspense>
  );
}

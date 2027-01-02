import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import RequestsQueue from "@/components/requests/requests-queue";
import { RequestsQueueSkeleton } from "@/components/requests/requests-skeleton";
import {
  parseRequestScope,
  parseRequestSort,
  parseRequestSortOption,
} from "@/lib/request-filters";
import { getServerRequestsQueue } from "./_lib/request-server-service";

export const metadata: Metadata = {
  title: "คิวคำขอ",
};

function readSingle(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function RequestsLoader({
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
      initialData={initialData.list ?? undefined}
      initialSummary={initialData.summary ?? undefined}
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

export default function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<RequestsQueueSkeleton mode="pending" />}>
      <RequestsLoader searchParams={searchParams} />
    </Suspense>
  );
}

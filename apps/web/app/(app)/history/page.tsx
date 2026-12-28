import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { getServerRequestsQueue } from "@/app/(app)/requests/_lib/request-server-service";
import RequestsQueue from "./_components/requests-queue";
import { RequestsQueueSkeleton } from "./_components/requests-skeleton";
import {
  VALID_SCOPES,
  VALID_SORTS,
  type RequestScopeFilter,
  type RequestSortOption,
} from "./_lib/request-filters";

export const metadata: Metadata = {
  title: "ประวัติคำขอ",
};

function readSingle(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseScope(raw: string | undefined): RequestScopeFilter {
  return raw && (VALID_SCOPES as readonly string[]).includes(raw)
    ? (raw as RequestScopeFilter)
    : "all";
}

function parseSortOption(raw: string | undefined): RequestSortOption {
  return raw && (VALID_SORTS as readonly string[]).includes(raw)
    ? (raw as RequestSortOption)
    : "ref_no_asc";
}

function parseSort(sortOption: RequestSortOption): {
  sortBy: string;
  order: "asc" | "desc";
} {
  switch (sortOption) {
    case "ref_no_desc":
      return { sortBy: "ref_no", order: "desc" };
    case "created_at_desc":
      return { sortBy: "created_at", order: "desc" };
    case "created_at_asc":
      return { sortBy: "created_at", order: "asc" };
    case "ref_no_asc":
    default:
      return { sortBy: "ref_no", order: "asc" };
  }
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
  const scope = parseScope(readSingle(sp.scope));
  const hospital = readSingle(sp.hospital) ?? "all";
  const assignee = isOperator ? undefined : (readSingle(sp.assignee) ?? "all");
  const sortOption = parseSortOption(readSingle(sp.sort));
  const { sortBy, order } = parseSort(sortOption);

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

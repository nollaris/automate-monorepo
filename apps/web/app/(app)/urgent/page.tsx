import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import UrgentQueue from "./_components/urgent-queue";
import { UrgentQueueSkeleton } from "./_components/urgent-skeleton";
import { getServerUrgentQueue } from "./_lib/urgent-server-service";

export const metadata: Metadata = {
  title: "งานเร่งด่วน",
};

function readSingle(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function UrgentLoader({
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
  const status = readSingle(sp.status) ?? "all";
  const match_status = readSingle(sp.match_status) ?? "all";
  const hospital = readSingle(sp.hospital) ?? "all";
  const assignee = isOperator ? undefined : (readSingle(sp.assignee) ?? "all");

  const initial = await getServerUrgentQueue({
    page,
    limit: 20,
    q,
    status,
    match_status,
    hospital,
    assignee,
  });

  return (
    <UrgentQueue
      initialData={initial.list ?? undefined}
      initialFilters={initial.filters ?? undefined}
      initialParams={{
        page,
        limit: 20,
        q,
        status,
        match_status,
        hospital,
        assignee,
      }}
    />
  );
}

export default function UrgentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<UrgentQueueSkeleton />}>
      <UrgentLoader searchParams={searchParams} />
    </Suspense>
  );
}

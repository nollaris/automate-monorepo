import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerRequestDetail } from "@/app/(app)/requests/_lib/request-server-service";
import RequestDetail from "../_components/request-detail";
import { RequestDetailSkeleton } from "../_components/requests-skeleton";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `คำขอ #${decodeURIComponent(id)}`,
  };
}

async function HistoryDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const refNo = decodeURIComponent(id);
  const { record, auditTrail } = await getServerRequestDetail(refNo);

  return (
    <RequestDetail
      refNoOverride={refNo}
      initialRecord={record}
      initialAuditTrails={auditTrail ?? undefined}
    />
  );
}

export default function HistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<RequestDetailSkeleton />}>
      <HistoryDetailLoader params={params} />
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerRequestDetail } from "@/app/(app)/requests/_lib/request-server-service";
import RequestDetail from "@/components/requests/request-detail";
import { RequestDetailSkeleton } from "@/components/requests/requests-skeleton";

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
      allowRequesterEdit={false}
      auditSortOrder="asc"
      auditScrollable={false}
    />
  );
}

export default function HistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<RequestDetailSkeleton />}>
        <HistoryDetailLoader params={params} />
      </Suspense>
    </div>
  );
}

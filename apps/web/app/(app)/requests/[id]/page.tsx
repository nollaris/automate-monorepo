import { Suspense } from "react";
import type { Metadata } from "next";
import RequestDetail from "@/components/requests/request-detail";
import { RequestDetailSkeleton } from "@/components/requests/requests-skeleton";
import { getServerRequestDetail } from "../_lib/request-server-service";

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

async function RequestDetailLoader({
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

export default function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<RequestDetailSkeleton />}>
        <RequestDetailLoader params={params} />
      </Suspense>
    </div>
  );
}

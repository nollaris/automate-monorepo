import { Suspense } from "react";
import type { Metadata } from "next";
import {
  getServerRequestAuditTrail,
  getServerRequestRecord,
} from "@/app/(app)/requests/_lib/request-server-service";
import { RequestAuditTrailSection } from "@/components/requests/request-audit-trail-section";
import RequestDetail from "@/components/requests/request-detail";
import {
  RequestAuditTrailSkeleton,
  RequestDetailSkeleton,
} from "@/components/requests/requests-skeleton";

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

async function HistoryAuditTrailLoader({ refNo }: { refNo: string }) {
  const { auditTrail } = await getServerRequestAuditTrail(refNo);
  return (
    <RequestAuditTrailSection
      refNo={refNo}
      initialAuditTrails={auditTrail ?? undefined}
      sortOrder="asc"
      scrollable={false}
    />
  );
}

async function HistoryRecordLoader({
  refNo,
  auditTrailSlot,
}: {
  refNo: string;
  auditTrailSlot: React.ReactNode;
}) {
  const { record } = await getServerRequestRecord(refNo);

  return (
    <RequestDetail
      refNoOverride={refNo}
      initialRecord={record}
      auditTrailSlot={auditTrailSlot}
      allowRequesterEdit={false}
      auditSortOrder="asc"
      auditScrollable={false}
    />
  );
}

export default async function HistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const refNo = decodeURIComponent(id);

  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<RequestDetailSkeleton />}>
        <HistoryRecordLoader
          refNo={refNo}
          auditTrailSlot={
            <Suspense fallback={<RequestAuditTrailSkeleton />}>
              <HistoryAuditTrailLoader refNo={refNo} />
            </Suspense>
          }
        />
      </Suspense>
    </div>
  );
}

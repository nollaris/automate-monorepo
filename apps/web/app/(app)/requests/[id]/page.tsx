import { Suspense } from "react";
import type { Metadata } from "next";
import { RequestAuditTrailSection } from "@/components/requests/request-audit-trail-section";
import RequestDetail from "@/components/requests/request-detail";
import {
  RequestAuditTrailSkeleton,
  RequestDetailSkeleton,
} from "@/components/requests/requests-skeleton";
import {
  getServerRequestAuditTrail,
  getServerRequestRecord,
} from "../_lib/request-server-service";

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

async function RequestAuditTrailLoader({ refNo }: { refNo: string }) {
  const { auditTrail } = await getServerRequestAuditTrail(refNo);
  return (
    <RequestAuditTrailSection
      refNo={refNo}
      initialAuditTrails={auditTrail ?? undefined}
    />
  );
}

async function RequestRecordLoader({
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
    />
  );
}

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const refNo = decodeURIComponent(id);

  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<RequestDetailSkeleton />}>
        <RequestRecordLoader
          refNo={refNo}
          auditTrailSlot={
            <Suspense fallback={<RequestAuditTrailSkeleton />}>
              <RequestAuditTrailLoader refNo={refNo} />
            </Suspense>
          }
        />
      </Suspense>
    </div>
  );
}

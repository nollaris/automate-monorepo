import { Suspense } from "react";
import type { Metadata } from "next";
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

export default function RequestDetailPage() {
  return (
    <Suspense fallback={<RequestDetailSkeleton />}>
      <RequestDetail />
    </Suspense>
  );
}

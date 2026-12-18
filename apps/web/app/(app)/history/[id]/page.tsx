import { Suspense } from "react";
import type { Metadata } from "next";
import RequestDetail from "@/features/requests/components/request-detail";
import { RequestDetailSkeleton } from "@/features/requests/components/requests-skeleton";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Request #${decodeURIComponent(id)}`,
  };
}

export default function HistoryDetailPage() {
  return (
    <Suspense fallback={<RequestDetailSkeleton />}>
      <RequestDetail basePath="/history" />
    </Suspense>
  );
}

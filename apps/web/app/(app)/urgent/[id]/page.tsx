import { Suspense } from "react";
import type { Metadata } from "next";
import UrgentDetail from "../_components/urgent-detail";
import { UrgentDetailSkeleton } from "../_components/urgent-skeleton";
import { getServerUrgentDetail } from "../_lib/urgent-server-service";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `งานเร่งด่วน #${decodeURIComponent(id)}`,
  };
}

async function UrgentDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { item } = await getServerUrgentDetail(id);
  return <UrgentDetail initialItem={item ?? undefined} />;
}

export default function UrgentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<UrgentDetailSkeleton />}>
        <UrgentDetailLoader params={params} />
      </Suspense>
    </div>
  );
}

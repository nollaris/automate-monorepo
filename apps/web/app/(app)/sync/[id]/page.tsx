import { Suspense } from "react";
import type { Metadata } from "next";
import { SyncDetail } from "@/features/sync/components/sync-detail";
import { SyncDetailSkeleton } from "@/features/sync/components/sync-skeleton";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `รายละเอียดงานซิงก์ #${decodeURIComponent(id)}`,
  };
}

export default async function SyncDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<SyncDetailSkeleton showHeader={false} />}>
        <SyncDetail id={id} />
      </Suspense>
    </div>
  );
}

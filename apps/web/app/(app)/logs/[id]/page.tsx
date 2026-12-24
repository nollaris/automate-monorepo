import { Suspense } from "react";
import type { Metadata } from "next";
import { LogDetail } from "@/features/logs/components/log-detail";
import { LogDetailSkeleton } from "@/features/logs/components/logs-skeleton";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `บันทึกการใช้งาน #${decodeURIComponent(id)}`,
  };
}

export default async function LogDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<LogDetailSkeleton showHeader={false} />}>
        <LogDetail id={id} />
      </Suspense>
    </div>
  );
}

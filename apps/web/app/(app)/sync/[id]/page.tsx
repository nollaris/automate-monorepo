import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@repo/ui/components/button";
import { SyncDetail } from "@/features/sync/components/sync-detail";
import { SyncDetailSkeleton } from "@/features/sync/components/sync-skeleton";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Sync Job #${decodeURIComponent(id)}`,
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
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/sync"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to Portal Sync</span>
        </Link>
      </div>

      <Suspense fallback={<SyncDetailSkeleton showHeader={false} />}>
        <SyncDetail id={id} />
      </Suspense>
    </div>
  );
}

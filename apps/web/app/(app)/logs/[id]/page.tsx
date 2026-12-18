import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@repo/ui/components/button";
import { LogDetail } from "@/features/logs/components/log-detail";
import { LogDetailSkeleton } from "@/features/logs/components/logs-skeleton";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Audit Log #${decodeURIComponent(id)}`,
  };
}

export default async function LogDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const rawReturnTo = query.returnTo;
  const backHref =
    rawReturnTo && (rawReturnTo === "/logs" || rawReturnTo.startsWith("/logs?"))
      ? rawReturnTo
      : "/logs";

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to Audit Logs</span>
        </Link>
      </div>

      <Suspense fallback={<LogDetailSkeleton showHeader={false} />}>
        <LogDetail id={id} />
      </Suspense>
    </div>
  );
}

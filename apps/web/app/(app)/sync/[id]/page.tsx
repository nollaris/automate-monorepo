import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@repo/ui/components/button";
import { ArrowLeft } from "lucide-react";
import { SyncDetail } from "../_components/sync-detail";
import { SyncDetailSkeleton } from "../_components/sync-skeleton";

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
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="รายละเอียดการซิงก์ข้อมูลเปิดให้ดูได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  const { id } = await params;
  const decodedId = decodeURIComponent(id);

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Link
              href="/sync"
              aria-label="กลับไปหน้าซิงก์ข้อมูล"
              className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
            >
              <ArrowLeft className="size-4" />
            </Link>
            <span>
              รายละเอียดงานซิงก์{" "}
              <span className="font-mono">#{decodedId.slice(0, 8)}</span>
            </span>
          </span>
        }
      />

      <Suspense fallback={<SyncDetailSkeleton showHeader={false} />}>
        <SyncDetail id={id} />
      </Suspense>
    </div>
  );
}

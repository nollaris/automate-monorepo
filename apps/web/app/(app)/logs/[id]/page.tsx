import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { buttonVariants } from "@repo/ui/components/button";
import { ArrowLeft } from "lucide-react";
import { LogDetail } from "../_components/log-detail";
import { LogDetailSkeleton } from "../_components/logs-skeleton";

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
  const user = await getServerCurrentUser();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  if (!canViewLogs) {
    return (
      <AccessDeniedCard description="บันทึกการใช้งานเปิดให้ดูได้เฉพาะผู้ดูแลระบบและผู้ตรวจสอบเท่านั้น" />
    );
  }

  const { id } = await params;
  const decodedId = decodeURIComponent(id);

  return (
    <div className="w-full space-y-4">
      <header className="flex items-center gap-2">
        <Link
          href="/logs"
          aria-label="กลับไปหน้าบันทึกการใช้งาน"
          className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
        >
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="text-lg font-semibold text-foreground">
          บันทึกการใช้งาน #{decodedId}
        </h1>
      </header>

      <Suspense fallback={<LogDetailSkeleton showHeader={false} />}>
        <LogDetail id={id} />
      </Suspense>
    </div>
  );
}

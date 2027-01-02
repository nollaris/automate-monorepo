import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { buttonVariants } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { ShieldAlert, SlidersHorizontal } from "lucide-react";
import PortalSync from "./_components/portal-sync";
import { PortalSyncSkeleton } from "./_components/sync-skeleton";
import { getServerSyncOverview } from "./_lib/sync-server-service";

export const metadata: Metadata = {
  title: "ซิงก์ข้อมูล",
};

async function SyncLoader() {
  const overview = await getServerSyncOverview(30);

  return (
    <PortalSync
      showHeader={false}
      initialAutoSync={overview.autoSync ?? undefined}
      initialCurrentJob={overview.currentJob}
      initialHistory={overview.history ?? undefined}
    />
  );
}

export default async function SyncPage() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
              <EmptyDescription>
                หน้าการซิงก์ข้อมูลเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-foreground">ซิงก์ข้อมูล</h1>
          <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
            ซิงก์รายการคำขอเปิดสิทธิ์ของพนักงานจากระบบพอร์ทัลโรงพยาบาล
          </p>
        </div>

        <Link
          href="/sync/patterns"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <SlidersHorizontal data-icon="inline-start" />
          <span>รูปแบบการซิงก์</span>
        </Link>
      </header>

      <Suspense fallback={<PortalSyncSkeleton showHeader={false} />}>
        <SyncLoader />
      </Suspense>
    </div>
  );
}

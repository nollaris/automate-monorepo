import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@repo/ui/components/button";
import { SlidersHorizontal } from "lucide-react";
import PortalSync from "./_components/portal-sync";
import { SyncHistorySection } from "./_components/sync-history-section";
import {
  SyncControlsSkeleton,
  SyncHistorySkeleton,
} from "./_components/sync-skeleton";
import {
  getServerSyncControls,
  getServerSyncHistory,
} from "./_lib/sync-server-service";

export const metadata: Metadata = {
  title: "ซิงก์ข้อมูล",
};

async function SyncHistoryLoader() {
  const history = await getServerSyncHistory(30);
  return <SyncHistorySection initialHistory={history ?? undefined} />;
}

async function SyncControlsLoader({
  historySlot,
}: {
  historySlot: React.ReactNode;
}) {
  const controls = await getServerSyncControls();

  return (
    <PortalSync
      showHeader={false}
      initialAutoSync={controls.autoSync ?? undefined}
      initialCurrentJob={controls.currentJob}
      historySlot={historySlot}
    />
  );
}

export default async function SyncPage() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="หน้าการซิงก์ข้อมูลเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full min-w-0 space-y-5">
      <PageHeader
        title="ซิงก์ข้อมูล"
        description="ซิงก์รายการคำขอเปิดสิทธิ์ของพนักงานจากระบบพอร์ทัลโรงพยาบาล"
        actions={
          <Link
            href="/sync/patterns"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <SlidersHorizontal data-icon="inline-start" />
            <span>รูปแบบการซิงก์</span>
          </Link>
        }
      />

      <Suspense fallback={<SyncControlsSkeleton />}>
        <SyncControlsLoader
          historySlot={
            <Suspense fallback={<SyncHistorySkeleton />}>
              <SyncHistoryLoader />
            </Suspense>
          }
        />
      </Suspense>
    </div>
  );
}

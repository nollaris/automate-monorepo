import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { ShieldAlert } from "lucide-react";
import PortalSync from "./_components/portal-sync";
import { PortalSyncSkeleton } from "./_components/sync-skeleton";
import { getServerSyncOverview } from "./_lib/sync-server-service";

export const metadata: Metadata = {
  title: "ซิงก์ข้อมูล",
};

async function SyncContent() {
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

  const overview = await getServerSyncOverview(30);

  return (
    <PortalSync
      initialAutoSync={overview.autoSync ?? undefined}
      initialCurrentJob={overview.currentJob}
      initialHistory={overview.history ?? undefined}
    />
  );
}

export default function SyncPage() {
  return (
    <Suspense fallback={<PortalSyncSkeleton />}>
      <SyncContent />
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import PortalSync from "./_components/portal-sync";
import { PortalSyncSkeleton } from "./_components/sync-skeleton";

export const metadata: Metadata = {
  title: "ซิงก์ข้อมูล",
};

export default function SyncPage() {
  return (
    <Suspense fallback={<PortalSyncSkeleton />}>
      <PortalSync />
    </Suspense>
  );
}

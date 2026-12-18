import { Suspense } from "react";
import type { Metadata } from "next";
import PortalSync from "@/features/sync/components/portal-sync";
import { PortalSyncSkeleton } from "@/features/sync/components/sync-skeleton";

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

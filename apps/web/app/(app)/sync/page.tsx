import { Suspense } from "react";
import type { Metadata } from "next";
import PortalSync from "@/features/sync/components/portal-sync";
import { PortalSyncSkeleton } from "@/features/sync/components/sync-skeleton";

export const metadata: Metadata = {
  title: "Portal Sync",
};

export default function SyncPage() {
  return (
    <Suspense fallback={<PortalSyncSkeleton />}>
      <PortalSync />
    </Suspense>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import UrgentQueue from "./_components/urgent-queue";
import { UrgentQueueSkeleton } from "./_components/urgent-skeleton";

export const metadata: Metadata = {
  title: "งานเร่งด่วน",
};

export default function UrgentPage() {
  return (
    <Suspense fallback={<UrgentQueueSkeleton />}>
      <UrgentQueue />
    </Suspense>
  );
}

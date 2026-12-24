import { Suspense } from "react";
import type { Metadata } from "next";
import RequestsQueue from "./_components/requests-queue";
import { RequestsQueueSkeleton } from "./_components/requests-skeleton";

export const metadata: Metadata = {
  title: "ประวัติคำขอ",
};

export default function HistoryPage() {
  return (
    <Suspense fallback={<RequestsQueueSkeleton mode="history" />}>
      <RequestsQueue mode="history" />
    </Suspense>
  );
}

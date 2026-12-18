import { Suspense } from "react";
import type { Metadata } from "next";
import RequestsQueue from "@/features/requests/components/requests-queue";
import { RequestsQueueSkeleton } from "@/features/requests/components/requests-skeleton";

export const metadata: Metadata = {
  title: "Requests History",
};

export default function HistoryPage() {
  return (
    <Suspense fallback={<RequestsQueueSkeleton mode="history" />}>
      <RequestsQueue mode="history" />
    </Suspense>
  );
}

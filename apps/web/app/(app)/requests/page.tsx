import { Suspense } from "react";
import type { Metadata } from "next";
import RequestsQueue from "@/features/requests/components/requests-queue";
import { RequestsQueueSkeleton } from "@/features/requests/components/requests-skeleton";

export const metadata: Metadata = {
  title: "คิวคำขอ",
};

export default function RequestsPage() {
  return (
    <Suspense fallback={<RequestsQueueSkeleton mode="pending" />}>
      <RequestsQueue mode="pending" />
    </Suspense>
  );
}

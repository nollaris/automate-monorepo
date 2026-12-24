import { Suspense } from "react";
import type { Metadata } from "next";
import RequestsQueue from "./_components/requests-queue";
import { RequestsQueueSkeleton } from "./_components/requests-skeleton";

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

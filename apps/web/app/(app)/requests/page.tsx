import type { Metadata } from "next";
import RequestsQueue from "./_components/requests-queue";

export type { RequestScopeFilter } from "./_components/requests-queue";

export const metadata: Metadata = {
  title: "Requests Queue",
};

export default function RequestsPage() {
  return <RequestsQueue mode="pending" />;
}

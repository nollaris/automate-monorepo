import type { Metadata } from "next";
import RequestsQueue from "../requests/_components/requests-queue";

export const metadata: Metadata = {
  title: "Requests History",
};

export default function HistoryPage() {
  return <RequestsQueue mode="history" />;
}

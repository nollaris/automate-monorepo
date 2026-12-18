import type { Metadata } from "next";
import { RequestsQueue } from "@/features/requests";

export const metadata: Metadata = {
  title: "Requests History",
};

export default function HistoryPage() {
  return <RequestsQueue mode="history" />;
}

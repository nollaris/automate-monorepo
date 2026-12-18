import type { Metadata } from "next";
import { RequestsQueue } from "@/features/requests";

export const metadata: Metadata = {
  title: "Requests Queue",
};

export default function RequestsPage() {
  return <RequestsQueue mode="pending" />;
}

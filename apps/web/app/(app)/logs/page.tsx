import { Metadata } from "next";
import { LogsDataTable } from "@/features/logs";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export default function LogsPage() {
  return <LogsDataTable />;
}

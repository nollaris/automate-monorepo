import { Metadata } from "next";
import { LogsDataTable } from "./_components/logs-data-table";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export default function LogsPage() {
  return <LogsDataTable />;
}

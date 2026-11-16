import { Metadata } from "next";
import { LogsView } from "./_components/logs-view";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export default function LogsPage() {
  return <LogsView />;
}

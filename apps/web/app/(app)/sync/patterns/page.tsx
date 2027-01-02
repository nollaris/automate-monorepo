import type { Metadata } from "next";
import SyncPatternsManagement from "./_components/sync-patterns-management";

export const metadata: Metadata = {
  title: "รูปแบบการซิงก์",
};

export default function SyncPatternsPage() {
  return <SyncPatternsManagement />;
}

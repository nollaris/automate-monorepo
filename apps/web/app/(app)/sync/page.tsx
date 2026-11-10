import { Metadata } from "next";
import { SyncView } from "./_components/sync-view";

export const metadata: Metadata = {
  title: "Portal Sync",
};

export default function SyncPage() {
  return <SyncView />;
}

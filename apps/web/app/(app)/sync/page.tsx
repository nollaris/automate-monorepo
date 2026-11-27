import type { Metadata } from "next";
import PortalSync from "./_components/portal-sync";

export const metadata: Metadata = {
  title: "Portal Sync",
};

export default function SyncPage() {
  return <PortalSync />;
}

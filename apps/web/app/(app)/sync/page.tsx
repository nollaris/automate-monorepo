import type { Metadata } from "next";
import { PortalSync } from "@/features/sync";

export const metadata: Metadata = {
  title: "Portal Sync",
};

export default function SyncPage() {
  return <PortalSync />;
}

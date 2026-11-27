import type { Metadata } from "next";
import SyncDetail from "../_components/sync-detail";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Sync Job #${decodeURIComponent(id)}`,
  };
}

export default function SyncDetailPage() {
  return <SyncDetail />;
}

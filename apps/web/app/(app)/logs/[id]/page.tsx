import type { Metadata } from "next";
import LogDetail from "../_components/log-detail";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Audit Log #${decodeURIComponent(id)}`,
  };
}

export default function LogDetailPage() {
  return <LogDetail />;
}

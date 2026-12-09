import type { Metadata } from "next";
import RequestDetail from "../../requests/_components/request-detail";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Request #${decodeURIComponent(id)}`,
  };
}

export default function HistoryDetailPage() {
  return <RequestDetail basePath="/history" />;
}

import type { Metadata } from "next";
import RequestDetail from "../_components/request-detail";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ ref_no: string }>;
}): Promise<Metadata> {
  const { ref_no } = await params;
  return {
    title: `Request ${decodeURIComponent(ref_no)}`,
  };
}

export default function RequestDetailPage() {
  return <RequestDetail />;
}

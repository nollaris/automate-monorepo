import { Metadata } from "next";
import { RequestDetailView } from "../_components/request-detail-view";

type Props = {
  params: Promise<{ ref_no: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ref_no } = await params;
  const decoded = decodeURIComponent(ref_no);
  return {
    title: `View Request ${decoded}`,
  };
}

export default function RequestDetailViewPage() {
  return <RequestDetailView />;
}

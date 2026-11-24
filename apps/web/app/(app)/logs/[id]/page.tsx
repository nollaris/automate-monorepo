import { Metadata } from "next";
import { LogDetailView } from "./_components/log-detail-view";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Audit Log #${id}`,
  };
}

export default function LogDetailPage() {
  return <LogDetailView />;
}

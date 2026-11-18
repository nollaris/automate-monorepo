import { Metadata } from "next";
import { RequestDetailView } from "../_components/request-detail-view";

type Props = {
  params: Promise<{ ref_no: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ref_no } = await params;
  const decoded = decodeURIComponent(ref_no);
  return {
    title: `View Request ${decoded}`,
  };
}

export default async function RequestDetailViewPage({ searchParams }: Props) {
  const resolvedSearchParams = await searchParams;
  const rawReturnTo = Array.isArray(resolvedSearchParams?.returnTo)
    ? resolvedSearchParams.returnTo[0]
    : resolvedSearchParams?.returnTo;
  const backHref =
    rawReturnTo && rawReturnTo.startsWith("/requests")
      ? rawReturnTo
      : "/requests";

  return <RequestDetailView backHref={backHref} />;
}

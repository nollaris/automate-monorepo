import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ ref_no: string }>;
};

export default async function RequestDetailPage({ params }: Props) {
  const { ref_no } = await params;
  redirect(`/requests/${encodeURIComponent(ref_no)}/view`);
}

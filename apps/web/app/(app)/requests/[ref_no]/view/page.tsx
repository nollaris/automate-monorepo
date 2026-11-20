import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ ref_no: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

export default async function LegacyRequestDetailViewRedirect({
  params,
  searchParams,
}: Props) {
  const { ref_no } = await params;
  const resolvedSearchParams = await searchParams;
  const rawReturnTo = Array.isArray(resolvedSearchParams?.returnTo)
    ? resolvedSearchParams.returnTo[0]
    : resolvedSearchParams?.returnTo;

  const base = `/requests/${encodeURIComponent(ref_no)}`;
  if (rawReturnTo && rawReturnTo.startsWith("/requests")) {
    redirect(`${base}?returnTo=${encodeURIComponent(rawReturnTo)}`);
  }
  redirect(base);
}

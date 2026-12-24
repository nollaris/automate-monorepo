import { Suspense } from "react";
import type { Metadata } from "next";
import UrgentDetail from "../_components/urgent-detail";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `งานเร่งด่วน #${decodeURIComponent(id)}`,
  };
}

export default function UrgentDetailPage() {
  return (
    <Suspense fallback={<div className="py-10 text-xs text-muted-foreground">กำลังโหลด...</div>}>
      <UrgentDetail />
    </Suspense>
  );
}

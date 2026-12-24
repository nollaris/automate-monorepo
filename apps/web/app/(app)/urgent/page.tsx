import { Suspense } from "react";
import type { Metadata } from "next";
import UrgentQueue from "./_components/urgent-queue";

export const metadata: Metadata = {
  title: "งานเร่งด่วน",
};

export default function UrgentPage() {
  return (
    <Suspense fallback={<div className="py-10 text-xs text-muted-foreground">กำลังโหลด...</div>}>
      <UrgentQueue />
    </Suspense>
  );
}

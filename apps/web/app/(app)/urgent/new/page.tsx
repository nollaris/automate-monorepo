import { Suspense } from "react";
import type { Metadata } from "next";
import UrgentNewForm from "../_components/urgent-new-form";

export const metadata: Metadata = {
  title: "สร้างงานเร่งด่วน",
};

export default function UrgentNewPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-xs text-muted-foreground">กำลังโหลด...</div>
      }
    >
      <UrgentNewForm />
    </Suspense>
  );
}

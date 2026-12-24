import { Suspense } from "react";
import type { Metadata } from "next";
import UrgentUploadForm from "../_components/urgent-upload-form";

export const metadata: Metadata = {
  title: "อัปโหลด PDF งานเร่งด่วน",
};

export default function UrgentUploadPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-xs text-muted-foreground">กำลังโหลด...</div>
      }
    >
      <UrgentUploadForm />
    </Suspense>
  );
}

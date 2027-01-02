import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import UrgentUploadForm from "../_components/urgent-upload-form";
import { getServerUrgentHospitals } from "../_lib/urgent-server-service";

export const metadata: Metadata = {
  title: "อัปโหลด PDF งานเร่งด่วน",
};

async function UrgentUploadLoader() {
  const user = await getServerCurrentUser();
  const canEdit = user?.role === "admin" || user?.role === "operator";
  const hospitals = canEdit ? await getServerUrgentHospitals() : null;
  return <UrgentUploadForm initialHospitals={hospitals ?? undefined} />;
}

export default function UrgentUploadPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-xs text-muted-foreground">กำลังโหลด...</div>
      }
    >
      <UrgentUploadLoader />
    </Suspense>
  );
}

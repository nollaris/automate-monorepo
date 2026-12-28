import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import UrgentNewForm from "../_components/urgent-new-form";
import { getServerUrgentHospitals } from "../_lib/urgent-server-service";

export const metadata: Metadata = {
  title: "สร้างงานเร่งด่วน",
};

async function UrgentNewLoader() {
  const user = await getServerCurrentUser();
  const canEdit = user?.role === "admin" || user?.role === "operator";
  const hospitals = canEdit ? await getServerUrgentHospitals() : null;
  return <UrgentNewForm initialHospitals={hospitals ?? undefined} />;
}

export default function UrgentNewPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10 text-xs text-muted-foreground">กำลังโหลด...</div>
      }
    >
      <UrgentNewLoader />
    </Suspense>
  );
}

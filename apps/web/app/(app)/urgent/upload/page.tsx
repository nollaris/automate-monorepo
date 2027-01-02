import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { UrgentFormSkeleton } from "../_components/urgent-skeleton";
import UrgentUploadForm from "../_components/urgent-upload-form";
import { getServerUrgentHospitals } from "../_lib/urgent-server-service";

export const metadata: Metadata = {
  title: "อัปโหลด PDF งานเร่งด่วน",
};

async function UrgentUploadLoader() {
  const user = await getServerCurrentUser();
  const canEdit = user?.role === "admin" || user?.role === "operator";
  const hospitals = canEdit ? await getServerUrgentHospitals() : null;
  return (
    <UrgentUploadForm
      showHeader={false}
      initialHospitals={hospitals ?? undefined}
    />
  );
}

export default function UrgentUploadPage() {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold text-foreground">
          อัปโหลด PDF งานเร่งด่วน
        </h1>
        <p className="text-xs text-muted-foreground">
          อัปโหลดแบบฟอร์ม PDF
          เพื่อให้ระบบดึงข้อมูลผู้ขอสิทธิ์มาแสดงให้ตรวจสอบก่อนบันทึก
        </p>
      </div>

      <Suspense fallback={<UrgentFormSkeleton />}>
        <UrgentUploadLoader />
      </Suspense>
    </div>
  );
}

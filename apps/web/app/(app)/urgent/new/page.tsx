import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import UrgentNewForm from "../_components/urgent-new-form";
import { UrgentFormSkeleton } from "../_components/urgent-skeleton";
import { getServerUrgentHospitals } from "../_lib/urgent-server-service";

export const metadata: Metadata = {
  title: "สร้างงานเร่งด่วน",
};

async function UrgentNewLoader() {
  const user = await getServerCurrentUser();
  const canEdit = user?.role === "admin" || user?.role === "operator";
  const hospitals = canEdit ? await getServerUrgentHospitals() : null;
  return (
    <UrgentNewForm
      showHeader={false}
      initialHospitals={hospitals ?? undefined}
    />
  );
}

export default function UrgentNewPage() {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold text-foreground">
          สร้างงานเร่งด่วน (กรอกข้อมูลเอง)
        </h1>
        <p className="text-xs text-muted-foreground">
          กรอกข้อมูลผู้ขอสิทธิ์สำหรับงานเร่งด่วนที่ยังไม่มีในระบบ Portal
          สามารถแนบไฟล์ PDF
          และตั้งรหัสผ่านเพิ่มเติมได้ในหน้ารายละเอียดหลังบันทึก
        </p>
      </div>

      <Suspense fallback={<UrgentFormSkeleton />}>
        <UrgentNewLoader />
      </Suspense>
    </div>
  );
}

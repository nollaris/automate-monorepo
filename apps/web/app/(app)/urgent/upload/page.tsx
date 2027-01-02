import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { buttonVariants } from "@repo/ui/components/button";
import { ArrowLeft } from "lucide-react";
import { UrgentFormSkeleton } from "../_components/urgent-skeleton";
import UrgentUploadForm from "../_components/urgent-upload-form";
import { getServerUrgentHospitals } from "../_lib/urgent-server-service";

export const metadata: Metadata = {
  title: "อัปโหลด PDF งานเร่งด่วน",
};

async function UrgentUploadLoader() {
  const hospitals = await getServerUrgentHospitals();
  return (
    <UrgentUploadForm
      showHeader={false}
      initialHospitals={hospitals ?? undefined}
    />
  );
}

export default async function UrgentUploadPage() {
  const user = await getServerCurrentUser();
  const canEdit = user?.role === "admin" || user?.role === "operator";

  if (!canEdit) {
    return (
      <AccessDeniedCard description="หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบและเจ้าหน้าที่ปฏิบัติการเท่านั้น" />
    );
  }

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <Link
            href="/urgent"
            aria-label="กลับไปหน้ารายการงานเร่งด่วน"
            className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
          >
            <ArrowLeft className="size-4" />
          </Link>
          <h1 className="text-lg font-semibold text-foreground">
            อัปโหลด PDF งานเร่งด่วน
          </h1>
        </div>
        <p className="text-xs text-muted-foreground">
          อัปโหลดแบบฟอร์ม PDF
          เพื่อให้ระบบดึงข้อมูลผู้ขอสิทธิ์มาแสดงให้ตรวจสอบก่อนบันทึก
        </p>
      </header>

      <Suspense fallback={<UrgentFormSkeleton />}>
        <UrgentUploadLoader />
      </Suspense>
    </div>
  );
}

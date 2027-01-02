import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { Plus } from "lucide-react";
import HospitalsManagement from "./_components/hospitals-management";
import { HospitalsManagementSkeleton } from "./_components/hospitals-skeleton";
import { getServerHospitals } from "./_lib/hospital-server-service";

export const metadata: Metadata = {
  title: "โรงพยาบาล",
};

async function HospitalsLoader() {
  const { hospitals, error } = await getServerHospitals();
  return (
    <HospitalsManagement
      showHeader={false}
      showActions={false}
      initialHospitals={hospitals ?? undefined}
      initialError={error ?? undefined}
    />
  );
}

export default async function HospitalsPage() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="ไซต์โรงพยาบาล"
        description="จัดการข้อมูลไซต์และรูปแบบจับคู่เอกสาร"
        actions={
          <Link
            href="/hospitals/new"
            className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
          >
            <Plus data-icon="inline-start" />
            <span>เพิ่มโรงพยาบาล</span>
          </Link>
        }
      />

      <Suspense
        fallback={
          <HospitalsManagementSkeleton showHeader={false} showActions={false} />
        }
      >
        <HospitalsLoader />
      </Suspense>
    </div>
  );
}

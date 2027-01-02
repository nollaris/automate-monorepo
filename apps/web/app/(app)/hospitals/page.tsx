import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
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
    <div className="w-full space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-foreground">ไซต์โรงพยาบาล</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            จัดการข้อมูลไซต์และรูปแบบจับคู่เอกสาร
          </p>
        </div>

        <Link
          href="/hospitals/new"
          className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
        >
          <Plus data-icon="inline-start" />
          <span>เพิ่มโรงพยาบาล</span>
        </Link>
      </header>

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

import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { ShieldAlert } from "lucide-react";
import HospitalsManagement from "./_components/hospitals-management";
import { HospitalsManagementSkeleton } from "./_components/hospitals-skeleton";
import { getServerHospitals } from "./_lib/hospital-server-service";

export const metadata: Metadata = {
  title: "โรงพยาบาล",
};

async function HospitalsLoader() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
              <EmptyDescription>
                หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  const { hospitals, error } = await getServerHospitals();
  return (
    <HospitalsManagement
      initialHospitals={hospitals ?? undefined}
      initialError={error ?? undefined}
    />
  );
}

export default function HospitalsPage() {
  return (
    <Suspense fallback={<HospitalsManagementSkeleton />}>
      <HospitalsLoader />
    </Suspense>
  );
}

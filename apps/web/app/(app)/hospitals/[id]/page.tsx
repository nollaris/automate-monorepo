import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import EditHospital from "../_components/edit-hospital";
import { EditHospitalSkeleton } from "../_components/hospitals-skeleton";
import { getServerHospital } from "../_lib/hospital-server-service";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `แก้ไขโรงพยาบาล #${decodeURIComponent(id)}`,
  };
}

async function EditHospitalLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { data } = await getServerHospital(id);
  return <EditHospital initialHospital={data ?? undefined} />;
}

export default async function EditHospitalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="หน้าแก้ไขโรงพยาบาลเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<EditHospitalSkeleton />}>
        <EditHospitalLoader params={params} />
      </Suspense>
    </div>
  );
}

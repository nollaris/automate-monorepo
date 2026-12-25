import { Suspense } from "react";
import type { Metadata } from "next";
import EditHospital from "../_components/edit-hospital";
import { EditHospitalSkeleton } from "../_components/hospitals-skeleton";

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

export default function EditHospitalPage() {
  return (
    <Suspense fallback={<EditHospitalSkeleton />}>
      <EditHospital />
    </Suspense>
  );
}

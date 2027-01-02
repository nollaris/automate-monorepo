import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { PageHeader } from "@/components/page-header";
import CreateHospital from "../_components/create-hospital";

export const metadata: Metadata = {
  title: "เพิ่มโรงพยาบาล",
};

export default async function NewHospitalPage() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="เพิ่มไซต์โรงพยาบาล"
        description="กำหนดข้อมูลไซต์และรูปแบบจับคู่เอกสาร"
      />

      <CreateHospital showHeader={false} />
    </div>
  );
}

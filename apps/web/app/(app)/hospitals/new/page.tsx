import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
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
    <div className="w-full space-y-4">
      <header className="min-w-0">
        <h1 className="text-lg font-semibold text-foreground">
          เพิ่มไซต์โรงพยาบาล
        </h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          กำหนดข้อมูลไซต์และรูปแบบจับคู่เอกสาร
        </p>
      </header>

      <CreateHospital showHeader={false} />
    </div>
  );
}

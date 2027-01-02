import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import CreateUser from "../_components/create-user";
import { CreateUserSkeleton } from "../_components/users-skeleton";
import { getServerRequestFilters } from "../_lib/user-server-service";

export const metadata: Metadata = {
  title: "เพิ่มผู้ใช้งานใหม่",
};

async function CreateUserLoader() {
  const { data } = await getServerRequestFilters();
  return <CreateUser initialFilters={data ?? undefined} />;
}

export default async function CreateUserPage() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="หน้าเพิ่มผู้ใช้งานเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full space-y-4">
      <header className="min-w-0">
        <h1 className="text-lg font-semibold text-foreground">
          เพิ่มผู้ใช้งานใหม่
        </h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          สร้างบัญชีใหม่พร้อมกำหนดบทบาทและโรงพยาบาลที่รับผิดชอบ
        </p>
      </header>

      <Suspense fallback={<CreateUserSkeleton showHeader={false} />}>
        <CreateUserLoader />
      </Suspense>
    </div>
  );
}

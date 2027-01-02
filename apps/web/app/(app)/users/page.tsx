import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { buttonVariants } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { UserPlus } from "lucide-react";
import UsersManagement from "./_components/users-management";
import { UsersManagementSkeleton } from "./_components/users-skeleton";
import { getServerUsers } from "./_lib/user-server-service";

export const metadata: Metadata = {
  title: "จัดการผู้ใช้งาน",
};

async function UsersLoader() {
  const { users } = await getServerUsers();
  return (
    <UsersManagement
      showHeader={false}
      showActions={false}
      initialUsers={users ?? undefined}
    />
  );
}

export default async function UsersPage() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="หน้าจัดการผู้ใช้งานเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-foreground">
            จัดการผู้ใช้งาน
          </h1>
          <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
            จัดการสิทธิ์ผู้ใช้งานระดับเจ้าหน้าที่ปฏิบัติการ ผู้ตรวจสอบ
            และผู้ดูแลระบบ
          </p>
        </div>

        <Link
          href="/users/new"
          className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
        >
          <UserPlus data-icon="inline-start" />
          <span>เพิ่มผู้ใช้งาน</span>
        </Link>
      </header>

      <Suspense
        fallback={
          <UsersManagementSkeleton showHeader={false} showActions={false} />
        }
      >
        <UsersLoader />
      </Suspense>
    </div>
  );
}

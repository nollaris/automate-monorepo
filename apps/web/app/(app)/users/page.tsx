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
import UsersManagement from "./_components/users-management";
import { UsersManagementSkeleton } from "./_components/users-skeleton";
import { getServerUsers } from "./_lib/user-server-service";

export const metadata: Metadata = {
  title: "จัดการผู้ใช้งาน",
};

async function UsersLoader() {
  const { users } = await getServerUsers();
  return (
    <UsersManagement showHeader={false} initialUsers={users ?? undefined} />
  );
}

export default async function UsersPage() {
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
                หน้าจัดการผู้ใช้งานเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="min-w-0">
        <h1 className="text-lg font-semibold text-foreground">
          จัดการผู้ใช้งาน
        </h1>
        <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
          จัดการสิทธิ์ผู้ใช้งานระดับเจ้าหน้าที่ปฏิบัติการ ผู้ตรวจสอบ
          และผู้ดูแลระบบ
        </p>
      </div>

      <Suspense fallback={<UsersManagementSkeleton showHeader={false} />}>
        <UsersLoader />
      </Suspense>
    </div>
  );
}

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
import CreateUser from "../_components/create-user";
import { CreateUserSkeleton } from "../_components/users-skeleton";
import { getServerRequestFilters } from "../_lib/user-server-service";

export const metadata: Metadata = {
  title: "เพิ่มผู้ใช้งานใหม่",
};

async function CreateUserLoader() {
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
                หน้าเพิ่มผู้ใช้งานเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  const { data } = await getServerRequestFilters();
  return <CreateUser initialFilters={data ?? undefined} />;
}

export default function CreateUserPage() {
  return (
    <Suspense fallback={<CreateUserSkeleton />}>
      <CreateUserLoader />
    </Suspense>
  );
}

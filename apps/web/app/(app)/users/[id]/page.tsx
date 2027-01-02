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
import EditUser from "../_components/edit-user";
import { EditUserSkeleton } from "../_components/users-skeleton";
import {
  getServerRequestFilters,
  getServerUser,
} from "../_lib/user-server-service";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `แก้ไขผู้ใช้งาน #${decodeURIComponent(id)}`,
  };
}

async function EditUserLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [userRes, filtersRes] = await Promise.all([
    getServerUser(id),
    getServerRequestFilters(),
  ]);

  return (
    <EditUser
      initialUser={userRes.data ?? undefined}
      initialFilters={filtersRes.data ?? undefined}
    />
  );
}

export default async function EditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await getServerCurrentUser();
  if (currentUser?.role !== "admin") {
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
                หน้าแก้ไขผู้ใช้งานเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <Suspense fallback={<EditUserSkeleton />}>
        <EditUserLoader params={params} />
      </Suspense>
    </div>
  );
}

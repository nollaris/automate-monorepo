import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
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
      <AccessDeniedCard description="หน้าแก้ไขผู้ใช้งานเปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full space-y-4">
      <header className="min-w-0">
        <h1 className="text-lg font-semibold text-foreground">แก้ไขผู้ใช้งาน</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          ปรับปรุงข้อมูลบัญชี บทบาท และโรงพยาบาลที่รับผิดชอบ
        </p>
      </header>

      <Suspense fallback={<EditUserSkeleton showHeader={false} />}>
        <EditUserLoader params={params} />
      </Suspense>
    </div>
  );
}

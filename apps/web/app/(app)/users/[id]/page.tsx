import { Suspense } from "react";
import type { Metadata } from "next";
import EditUser from "../_components/edit-user";
import { EditUserSkeleton } from "../_components/users-skeleton";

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

export default function EditUserPage() {
  return (
    <Suspense fallback={<EditUserSkeleton />}>
      <EditUser />
    </Suspense>
  );
}

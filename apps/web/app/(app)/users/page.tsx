import { Suspense } from "react";
import type { Metadata } from "next";
import UsersManagement from "@/features/users/components/users-management";
import { UsersManagementSkeleton } from "@/features/users/components/users-skeleton";

export const metadata: Metadata = {
  title: "จัดการผู้ใช้งาน",
};

export default function UsersPage() {
  return (
    <Suspense fallback={<UsersManagementSkeleton />}>
      <UsersManagement />
    </Suspense>
  );
}

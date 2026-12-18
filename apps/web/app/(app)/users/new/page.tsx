import { Suspense } from "react";
import type { Metadata } from "next";
import CreateUser from "@/features/users/components/create-user";
import { CreateUserSkeleton } from "@/features/users/components/users-skeleton";

export const metadata: Metadata = {
  title: "เพิ่มผู้ใช้งานใหม่",
};

export default function CreateUserPage() {
  return (
    <Suspense fallback={<CreateUserSkeleton />}>
      <CreateUser />
    </Suspense>
  );
}

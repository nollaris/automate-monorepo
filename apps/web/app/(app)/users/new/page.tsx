import { Suspense } from "react";
import type { Metadata } from "next";
import CreateUser from "../_components/create-user";
import { CreateUserSkeleton } from "../_components/users-skeleton";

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

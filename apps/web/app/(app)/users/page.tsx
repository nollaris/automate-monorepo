import type { Metadata } from "next";
import { UsersManagement } from "@/features/users";

export const metadata: Metadata = {
  title: "Users",
};

export default function UsersPage() {
  return <UsersManagement />;
}

import type { Metadata } from "next";
import UsersManagement from "./_components/users-management";

export const metadata: Metadata = {
  title: "Users",
};

export default function UsersPage() {
  return <UsersManagement />;
}

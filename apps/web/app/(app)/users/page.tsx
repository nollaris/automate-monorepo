import { Metadata } from "next";
import { UsersView } from "./_components/users-view";

export const metadata: Metadata = {
  title: "User Management",
};

export default function UsersPage() {
  return <UsersView />;
}

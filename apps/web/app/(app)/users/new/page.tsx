import type { Metadata } from "next";
import { CreateUser } from "@/features/users";

export const metadata: Metadata = {
  title: "Create User",
};

export default function CreateUserPage() {
  return <CreateUser />;
}

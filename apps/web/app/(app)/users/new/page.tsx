import type { Metadata } from "next";
import CreateUser from "../_components/create-user";

export const metadata: Metadata = {
  title: "Create User",
};

export default function CreateUserPage() {
  return <CreateUser />;
}

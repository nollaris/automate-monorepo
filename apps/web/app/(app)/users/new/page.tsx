import { Metadata } from "next";
import { CreateUserView } from "./_components/create-user-view";

export const metadata: Metadata = {
  title: "Create User",
};

export default function CreateUserPage() {
  return <CreateUserView />;
}
